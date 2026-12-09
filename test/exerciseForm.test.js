import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "fitzortness-form-test-"));
const datasetRoot = path.join(tempDir, "dataset");
process.env.DB_PATH = path.join(tempDir, "test.db");
process.env.DATASET_PATH = path.join(datasetRoot, "data", "exercises.json");

const { getDb } = await import("../src/db.js");
const { lookupExerciseForm } = await import("../src/exerciseForm.js");

function approveAnimation(exerciseId, remoteUrl) {
  getDb().prepare(`
    INSERT INTO exercise_media (
      exercise_id, remote_url, media_type, source, source_url, license, license_url, attribution, sha256, enabled
    ) VALUES (?, ?, 'image/gif', 'Test Source', 'https://example.test/source', 'Test License', 'https://example.test/license', 'Test Author', ?, 1)
  `).run(exerciseId, remoteUrl, "3b34c6906f7eece822ea010af5ad778c45f86cfbed167b84e33b9f3f293f98b8");
}

test.after(() => {
  getDb().close();
  fs.rmSync(tempDir, { recursive: true, force: true });
});

test("an approved exercise returns its dataset instructions and animation with a credit block", () => {
  const db = getDb();
  db.prepare(`
    INSERT INTO exercises (id, name, equipment, target, instructions_tr, gif_url, secondary_muscles_json, raw_json)
    VALUES (?, ?, ?, ?, ?, ?, '[]', '{}')
  `).run("bench", "Barbell Bench Press", "barbell", "pectorals", "Kurek kemiklerini geriye al ve bari kontrollu indir.", "videos/bench.gif");
  db.prepare(`
    INSERT INTO exercise_metadata (exercise_id, movement_pattern, exercise_type, difficulty, metadata_status)
    VALUES (?, 'horizontal_push', 'compound', 'intermediate', 'reviewed')
  `).run("bench");
  approveAnimation("bench", "https://upload.wikimedia.org/example/bench.gif");

  const found = lookupExerciseForm("bench press");

  assert.equal(found.exercise.name, "Barbell Bench Press");
  assert.equal(found.exercise.instructions_tr, "Kurek kemiklerini geriye al ve bari kontrollu indir.");
  assert.equal(found.animation.remoteUrl, "https://upload.wikimedia.org/example/bench.gif");
  assert.equal(found.animation.creditText, [
    "Not: Animasyon genel gorsel referanstir; kisiye ozel teknik degerlendirme degildir.",
    "Medya: Test Author",
    "Kaynak: https://example.test/source",
    "Lisans: Test License - https://example.test/license"
  ].join("\n"));
});

test("an exercise without approved media still returns its instructions", () => {
  const db = getDb();
  db.prepare(`
    INSERT INTO exercises (id, name, equipment, target, instructions_tr, gif_url, secondary_muscles_json, raw_json)
    VALUES (?, ?, 'dumbbell', 'biceps', 'Dirseklerini sabit tut.', 'videos/missing.gif', '[]', '{}')
  `).run("missing-gif", "No Gif Curl");
  db.prepare(`
    INSERT INTO exercise_metadata (exercise_id, movement_pattern, exercise_type, difficulty, metadata_status)
    VALUES (?, 'elbow_flexion', 'isolation', 'beginner', 'reviewed')
  `).run("missing-gif");

  const found = lookupExerciseForm("No Gif Curl");

  assert.equal(found.exercise.name, "No Gif Curl");
  assert.equal(found.exercise.instructions_tr, "Dirseklerini sabit tut.");
  assert.equal(found.animation, null);
});

test("a legacy dataset GIF is not offered without an approved media record", () => {
  const db = getDb();
  db.prepare(`
    INSERT INTO exercises (id, name, equipment, target, instructions_tr, gif_url, secondary_muscles_json, raw_json)
    VALUES ('legacy-only', 'Legacy Curl', 'dumbbell', 'biceps', 'Dirseklerini sabit tut.', 'videos/legacy.gif', '[]', '{}')
  `).run();
  db.prepare(`
    INSERT INTO exercise_metadata (exercise_id, movement_pattern, exercise_type, difficulty, metadata_status)
    VALUES ('legacy-only', 'elbow_flexion', 'isolation', 'beginner', 'reviewed')
  `).run();

  assert.equal(lookupExerciseForm("Legacy Curl").animation, null);
});

test("a generic exercise name resolves to its seeded canonical match", () => {
  const db = getDb();
  const insertExercise = db.prepare(`
    INSERT INTO exercises (id, name, equipment, target, instructions_tr, gif_url, secondary_muscles_json, raw_json)
    VALUES (?, ?, 'barbell', 'glutes', 'Bari kontrollu kaldir.', ?, '[]', '{}')
  `);
  const insertMetadata = db.prepare(`
    INSERT INTO exercise_metadata (exercise_id, movement_pattern, exercise_type, difficulty, metadata_status)
    VALUES (?, 'hinge', 'compound', 'advanced', ?)
  `);
  insertExercise.run("deadlift-1", "Barbell Romanian Deadlift", "videos/bench.gif");
  insertMetadata.run("deadlift-1", "reviewed");
  insertExercise.run("deadlift-2", "Barbell Deadlift", "videos/deadlift.gif");
  insertMetadata.run("deadlift-2", "auto_tagged");
  approveAnimation("deadlift-2", "https://upload.wikimedia.org/example/deadlift.gif");

  const found = lookupExerciseForm("deadlift");

  assert.equal(found.exercise.name, "Barbell Deadlift");
  assert.equal(found.animation.remoteUrl, "https://upload.wikimedia.org/example/deadlift.gif");
});

test("a question-shaped exercise name still resolves the exercise", () => {
  assert.equal(lookupExerciseForm("bench press nasil yapilir").exercise.name, "Barbell Bench Press");
});

test("an unknown exercise name resolves to nothing", () => {
  assert.equal(lookupExerciseForm("Uyku pozisyonu"), null);
  assert.equal(lookupExerciseForm("hareketi goster"), null);
  assert.equal(lookupExerciseForm(""), null);
});
