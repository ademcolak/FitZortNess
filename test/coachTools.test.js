import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";

async function withFreshDatabase(run, { userMessage = "" } = {}) {
  const directory = mkdtempSync(path.join(tmpdir(), "fitzortness-agent-tools-"));
  process.env.DB_PATH = path.join(directory, "test.db");
  let database;
  try {
    const { getDb, getOrCreateUser } = await import(`../src/db.js?test=${Date.now()}-${Math.random()}`);
    const { createCoachToolExecutor, getActiveCoachDrafts } = await import(`../src/coachTools.js?test=${Date.now()}-${Math.random()}`);
    const user = getOrCreateUser({ id: Math.floor(Math.random() * 1_000_000), first_name: "Test" });
    database = getDb();
    const animations = [];
    const execute = createCoachToolExecutor(user.id, {
      userMessage,
      database,
      onExerciseAnimation: (animation) => animations.push(animation)
    });
    await run({ database, user, execute, animations, getDrafts: () => getActiveCoachDrafts(user.id, database) });
  } finally {
    database?.close();
    rmSync(directory, { recursive: true, force: true });
  }
}

test("program preparation stays as a non-blocking draft until required context is known", async () => {
  await withFreshDatabase(async ({ execute, getDrafts }) => {
    const first = await execute("prepare_training_program", { days_per_week: 3, generate: false });
    assert.equal(first.status, "draft");
    assert.ok(first.missing_fields.includes("goal"));
    assert.equal(getDrafts()[0].payload.days_per_week, 3);

    const unrelatedTurnDoesNotTouchDraft = getDrafts();
    assert.equal(unrelatedTurnDoesNotTouchDraft.length, 1);
    assert.equal(unrelatedTurnDoesNotTouchDraft[0].kind, "program_creation");
  });
});

test("a completed program draft invokes the deterministic generator", async () => {
  await withFreshDatabase(async ({ database, user, execute, getDrafts }) => {
    const result = await execute("prepare_training_program", {
      goal: "muscle_gain",
      level: "beginner",
      days_per_week: 3,
      equipment: ["gym"],
      injuries: [],
      generate: true
    });

    assert.equal(result.status, "created");
    assert.match(result.program_text, /Gun|Program|Full Body/i);
    assert.equal(database.prepare("SELECT COUNT(*) AS count FROM workout_programs WHERE user_id = ? AND active = 1").get(user.id).count, 1);
    assert.deepEqual(getDrafts(), []);
  });
});

test("program analysis draft can pause for weekly frequency and resume later", async () => {
  await withFreshDatabase(async ({ execute, getDrafts }) => {
    const programText = "Bench Press 4x10\nLat Pulldown 4x10";
    const first = await execute("analyze_training_program", { program_text: programText });
    assert.equal(first.status, "draft");
    assert.deepEqual(first.missing_fields, ["days_per_week"]);
    assert.equal(getDrafts()[0].payload.program_text, programText);

    const resumed = await execute("analyze_training_program", { days_per_week: 3 });
    assert.equal(resumed.status, "analyzed");
    assert.match(resumed.analysis_text, /Analiz|set|frekans/i);
    assert.deepEqual(getDrafts(), []);
  });
});

test("a draft is discarded only through an explicit agent tool call", async () => {
  await withFreshDatabase(async ({ execute, getDrafts }) => {
    await execute("prepare_training_program", { days_per_week: 3, generate: false });
    assert.equal(getDrafts().length, 1);

    const result = await execute("discard_training_draft", { kind: "program_creation" });
    assert.equal(result.status, "discarded");
    assert.deepEqual(getDrafts(), []);
  });
});

test("impossible program frequency is rejected by the deterministic validator", async () => {
  await withFreshDatabase(async ({ execute, getDrafts }) => {
    const result = await execute("prepare_training_program", { days_per_week: 0, generate: false });
    assert.equal(result.status, "invalid");
    assert.equal(result.field, "days_per_week");
    assert.match(result.message, /0 gunse|0 günse/i);
    assert.deepEqual(getDrafts(), []);
  });
});

test("malformed model tool arguments are rejected before draft persistence", async () => {
  await withFreshDatabase(async ({ execute, getDrafts }) => {
    const result = await execute("prepare_training_program", { equipment: "gym", generate: false });

    assert.deepEqual(result, { status: "error", error: "Gecersiz arac argumanlari." });
    assert.deepEqual(getDrafts(), []);
  });
});

test("a sport-specific request keeps the classic gym program tool from firing", async () => {
  await withFreshDatabase(async ({ execute, getDrafts }) => {
    const result = await execute("prepare_training_program", { goal: "general_fitness", generate: false });

    assert.equal(result.status, "out_of_scope");
    assert.equal(result.reason, "sport_specific");
    assert.deepEqual(getDrafts(), []);
  }, { userMessage: "yuzme icin haftalik program hazirlar misin?" });
});

test("free-text priority and deemphasized muscles are normalized to the canonical vocabulary", async () => {
  await withFreshDatabase(async ({ execute, getDrafts }) => {
    const result = await execute("prepare_training_program", {
      priority_muscles: ["karin"],
      deemphasized_muscles: ["sirt"],
      generate: false
    });

    assert.deepEqual(result.collected.priority_muscles, ["abs"]);
    assert.deepEqual(getDrafts()[0].payload.priority_muscles, ["abs"]);
    assert.deepEqual(getDrafts()[0].payload.deemphasized_muscles, ["back"]);
  });
});

function clearExerciseCatalog(database) {
  database.exec("DELETE FROM exercise_media; DELETE FROM exercise_metadata; DELETE FROM exercises;");
}

function seedExercise(database, { id, name, equipment, target, instructions, animation = null }) {
  database.prepare(`
    INSERT INTO exercises (id, name, equipment, target, instructions_tr, secondary_muscles_json, raw_json)
    VALUES (?, ?, ?, ?, ?, '[]', '{}')
  `).run(id, name, equipment, target, instructions);
  database.prepare(`
    INSERT INTO exercise_metadata (exercise_id, movement_pattern, exercise_type, difficulty, metadata_status)
    VALUES (?, 'horizontal_push', 'compound', 'intermediate', 'reviewed')
  `).run(id);
  if (!animation) return;
  database.prepare(`
    INSERT INTO exercise_media (
      exercise_id, remote_url, media_type, source, source_url, license, license_url, attribution, sha256, enabled
    ) VALUES (?, ?, 'image/gif', 'Test Source', 'https://example.test/source', 'CC BY-SA 4.0',
      'https://example.test/license', 'Test Author', ?, 1)
  `).run(id, animation, "3b34c6906f7eece822ea010af5ad778c45f86cfbed167b84e33b9f3f293f98b8");
}

test("a form question returns exercise knowledge the model can voice itself", async () => {
  await withFreshDatabase(async ({ database, execute }) => {
    clearExerciseCatalog(database);
    seedExercise(database, {
      id: "bench",
      name: "Barbell Bench Press",
      equipment: "barbell",
      target: "pectorals",
      instructions: "Kurek kemiklerini geriye al ve bari kontrollu indir."
    });

    const result = await execute("explain_exercise_form", { exercise_name: "bench press" });

    assert.equal(result.status, "found");
    assert.equal(result.exercise.name, "Barbell Bench Press");
    assert.equal(result.exercise.target, "pectorals");
    assert.equal(result.exercise.instructions, "Kurek kemiklerini geriye al ve bari kontrollu indir.");
    assert.equal(result.animation_attached, false);
    assert.doesNotMatch(JSON.stringify(result), /Test Author|example.test|CC BY-SA/i);
  });
});

test("an approved animation is handed to the transport with its licence text verbatim", async () => {
  await withFreshDatabase(async ({ database, execute, animations }) => {
    clearExerciseCatalog(database);
    seedExercise(database, {
      id: "bench",
      name: "Barbell Bench Press",
      equipment: "barbell",
      target: "pectorals",
      instructions: "Kurek kemiklerini geriye al ve bari kontrollu indir.",
      animation: "https://upload.wikimedia.org/example/bench.gif"
    });

    const result = await execute("explain_exercise_form", { exercise_name: "bench press" });

    assert.equal(result.status, "found");
    assert.equal(result.animation_attached, true);
    assert.doesNotMatch(JSON.stringify(result), /Test Author|example.test|CC BY-SA/i);
    assert.equal(animations.length, 1);
    assert.equal(animations[0].remoteUrl, "https://upload.wikimedia.org/example/bench.gif");
    assert.equal(animations[0].creditText, [
      "Not: Animasyon genel gorsel referanstir; kisiye ozel teknik degerlendirme degildir.",
      "Medya: Test Author",
      "Kaynak: https://example.test/source",
      "Lisans: CC BY-SA 4.0 - https://example.test/license"
    ].join("\n"));
  });
});

test("exercises with and without an approved animation return the same answer shape", async () => {
  await withFreshDatabase(async ({ database, execute, animations }) => {
    clearExerciseCatalog(database);
    seedExercise(database, {
      id: "bench",
      name: "Barbell Bench Press",
      equipment: "barbell",
      target: "pectorals",
      instructions: "Kurek kemiklerini geriye al ve bari kontrollu indir.",
      animation: "https://upload.wikimedia.org/example/bench.gif"
    });
    seedExercise(database, {
      id: "curl",
      name: "Dumbbell Biceps Curl",
      equipment: "dumbbell",
      target: "biceps",
      instructions: "Dirseklerini govdene sabitle."
    });

    const withAnimation = await execute("explain_exercise_form", { exercise_name: "bench press" });
    const withoutAnimation = await execute("explain_exercise_form", { exercise_name: "dumbbell biceps curl" });

    assert.deepEqual(Object.keys(withAnimation), Object.keys(withoutAnimation));
    assert.equal(withAnimation.instruction, withoutAnimation.instruction);
    assert.equal(withoutAnimation.status, "found");
    assert.equal(animations.length, 1);
  });
});

test("an unknown exercise is reported instead of guessed", async () => {
  await withFreshDatabase(async ({ database, execute, animations }) => {
    clearExerciseCatalog(database);
    const result = await execute("explain_exercise_form", { exercise_name: "zort hareketi" });

    assert.equal(result.status, "not_found");
    assert.deepEqual(animations, []);
  });
});

test("a form tool call without an exercise name is rejected", async () => {
  await withFreshDatabase(async ({ execute }) => {
    assert.deepEqual(await execute("explain_exercise_form", {}), { status: "error", error: "Gecersiz arac argumanlari." });
  });
});
