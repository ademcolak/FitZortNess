import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "fitzortness-user-commands-"));
process.env.DB_PATH = path.join(tempDir, "test.db");

const { getDb, getOrCreateUser, getProfile, getActiveProgram } = await import("../src/db.js");
const { parseCommand, isUserCommand, runUserCommand, userHelpText, USER_COMMANDS } = await import("../src/userCommands.js");
const { createCoachToolExecutor } = await import("../src/coachTools.js");

test.after(() => {
  getDb().close();
  fs.rmSync(tempDir, { recursive: true, force: true });
});

let nextTelegramId = 1000;
function newUser() {
  return getOrCreateUser({ id: nextTelegramId++, first_name: "Test" });
}

const PROGRAM = {
  days_per_week: 3,
  days: [
    { name: "Gun 1 - Full Body", estimated_duration_min: 55, exercises: [{ exercise: { name: "Barbell Bench Press" }, sets: 3, reps: "8-10", rest_sec: 120 }] }
  ]
};

function saveProgram(userId, program = PROGRAM, active = 1) {
  getDb().prepare("INSERT INTO workout_programs (user_id, program_json, active) VALUES (?, ?, ?)").run(userId, JSON.stringify(program), active);
}

function saveProfile(userId) {
  getDb().prepare(`
    INSERT INTO user_profiles (user_id, goal, level, days_per_week, equipment_json, injuries_json, priority_muscles_json, session_duration_min)
    VALUES (?, 'muscle_gain', 'intermediate', 4, '["gym"]', '["omuz"]', '["chest"]', 60)
  `).run(userId);
}

function countRows(table, userId) {
  return getDb().prepare(`SELECT COUNT(*) AS count FROM ${table} WHERE user_id = ?`).get(userId).count;
}

test("commands are parsed without the bot mention and case-insensitively", () => {
  assert.deepEqual(parseCommand("/Program@FitZortNessBot"), { name: "/program", args: [] });
  assert.deepEqual(parseCommand("  /verimi_sil   onayla "), { name: "/verimi_sil", args: ["onayla"] });
  assert.equal(isUserCommand("/program"), true);
  assert.equal(isUserCommand("/profile"), false);
});

test("help lists every user command", () => {
  const help = userHelpText();
  for (const { command } of USER_COMMANDS) assert.match(help, new RegExp(`/${command} - `));
  assert.equal(runUserCommand({ name: "/help" }), help);
});

test("/program explains how to create a program when none is saved", () => {
  const user = newUser();
  for (const userId of [user.id, null]) {
    const reply = runUserCommand({ name: "/program", userId });
    assert.match(reply, /aktif programin yok/i);
    assert.match(reply, /program hazirla/i);
  }
});

test("/program shows the creation date as the Europe/Istanbul calendar day", () => {
  const user = newUser();
  getDb().prepare("INSERT INTO workout_programs (user_id, program_json, active, created_at) VALUES (?, ?, 1, '2026-03-10 22:15:00')").run(user.id, JSON.stringify(PROGRAM));

  assert.match(runUserCommand({ name: "/program", userId: user.id }), /^Aktif programin \(2026-03-11 tarihinde olusturuldu\):/);
});

test("/program shows the saved active program without an analysis section", () => {
  const user = newUser();
  saveProgram(user.id, { ...PROGRAM, days: [{ name: "Eski Gun", exercises: [] }] }, 0);
  saveProgram(user.id);

  const reply = runUserCommand({ name: "/program", userId: user.id });

  assert.match(reply, /^Aktif programin \(\d{4}-\d{2}-\d{2} tarihinde olusturuldu\):/);
  assert.match(reply, /Program: haftada 3 gun/);
  assert.match(reply, /Gun 1 - Full Body \(~55 dk\)/);
  assert.match(reply, /- Barbell Bench Press: 3 set x 8-10, dinlenme 120 sn/);
  assert.doesNotMatch(reply, /Eski Gun|Analiz/);
});

test("/program never shows another user's program", () => {
  const owner = newUser();
  const other = newUser();
  saveProgram(owner.id);

  assert.match(runUserCommand({ name: "/program", userId: other.id }), /aktif programin yok/i);
});

test("/profil explains that nothing is saved yet", () => {
  const user = newUser();
  assert.match(runUserCommand({ name: "/profil", userId: user.id }), /Kayitli profilin yok/);
  assert.match(runUserCommand({ name: "/profil", userId: null }), /Kayitli profilin yok/);
});

test("/profil shows goal, level, days, equipment and limitations in Turkish", () => {
  const user = newUser();
  saveProfile(user.id);

  const reply = runUserCommand({ name: "/profil", userId: user.id });

  assert.match(reply, /- Hedef: kas kazanimi/);
  assert.match(reply, /- Seviye: orta/);
  assert.match(reply, /- Haftalik antrenman gunu: 4/);
  assert.match(reply, /- Ekipman: gym/);
  assert.match(reply, /- Kisit\/sakatlik: omuz/);
  assert.match(reply, /- Oncelikli bolgeler: chest/);
  assert.match(reply, /- Seans suresi: 60 dk/);
  assert.doesNotMatch(reply, /Yas:|Boy:|Kilo:|Istenmeyen hareketler/);
});

function seedProfile(userId) {
  getDb().prepare("INSERT INTO user_profiles (user_id, goal, level, days_per_week, equipment_json, injuries_json, updated_at) VALUES (?, 'strength', 'beginner', 3, '[\"dumbbell\"]', '[\"diz\"]', '2020-01-01 00:00:00')").run(userId);
}

test("/profil corrects goal, level and weekly days of the caller's own profile only", () => {
  const user = newUser();
  const other = newUser();
  seedProfile(user.id);
  seedProfile(other.id);

  const goal = runUserCommand({ name: "/profil", args: ["Hedef", "YAĞ"], userId: user.id });
  runUserCommand({ name: "/profil", args: ["seviye", "ileri"], userId: user.id });
  runUserCommand({ name: "/profil", args: ["gün", "4"], userId: user.id });

  assert.match(goal, /^Profil guncellendi\. Aktif programin degismedi/);
  assert.match(goal, /- Hedef: yag yakimi/);
  const profile = getProfile(user.id);
  assert.deepEqual([profile.goal, profile.level, profile.days_per_week], ["fat_loss", "advanced", 4]);
  assert.deepEqual([profile.equipment, profile.injuries], [["dumbbell"], ["diz"]]);
  assert.notEqual(profile.updated_at, "2020-01-01 00:00:00");
  const untouched = getProfile(other.id);
  assert.deepEqual([untouched.goal, untouched.level, untouched.days_per_week, untouched.updated_at], ["strength", "beginner", 3, "2020-01-01 00:00:00"]);
});

test("/profil rejects unknown fields and out-of-range values without changing the row", () => {
  const user = newUser();
  seedProfile(user.id);

  for (const args of [["gun", "6"], ["gun", "cok"], ["hedef", "ucmak"], ["hedef"], ["ekipman", "dumbbell"], ["goal", "strength"], ["updated_at", "x"]]) {
    assert.match(runUserCommand({ name: "/profil", args, userId: user.id }), /\/profil gun 3 \| 4 \| 5/, args.join(" "));
  }
  assert.match(runUserCommand({ name: "/profil", args: ["gun", "6"], userId: user.id }), /^Degismedi\. .*3, 4 veya 5/);
  const profile = getProfile(user.id);
  assert.deepEqual([profile.goal, profile.level, profile.days_per_week, profile.updated_at], ["strength", "beginner", 3, "2020-01-01 00:00:00"]);
});

test("/profil with a correction creates no profile for a user who has none", () => {
  const user = newUser();

  assert.match(runUserCommand({ name: "/profil", args: ["gun", "4"], userId: user.id }), /Kayitli profilin yok/);
  assert.match(runUserCommand({ name: "/profil", args: ["gun", "4"], userId: null }), /Kayitli profilin yok/);
  assert.equal(getProfile(user.id), null);
});

test("a /profil correction also fixes the same field in a pending program draft", async () => {
  const user = newUser();
  seedProfile(user.id);
  const execute = createCoachToolExecutor(user.id);
  await execute("prepare_training_program", { days_per_week: 3, goal: "strength" });

  runUserCommand({ name: "/profil", args: ["gun", "5"], userId: user.id });
  const draft = await execute("prepare_training_program", {});

  assert.equal(draft.collected.days_per_week, 5);
  assert.equal(draft.collected.goal, "strength");
});

test("/verimi_sil asks for an explicit confirmation and deletes nothing", () => {
  const user = newUser();
  saveProfile(user.id);
  saveProgram(user.id);

  for (const args of [[], ["evet"], ["CONFIRM"]]) {
    const reply = runUserCommand({ name: "/verimi_sil", args, userId: user.id });
    assert.match(reply, /\/verimi_sil onayla/);
    assert.match(reply, /geri alinamaz/);
  }
  assert.ok(getProfile(user.id));
  assert.ok(getActiveProgram(user.id));
});

test("/verimi_sil onayla removes the user's own data and nobody else's", () => {
  const user = newUser();
  const bystander = newUser();
  const db = getDb();
  for (const target of [user, bystander]) {
    saveProfile(target.id);
    saveProgram(target.id);
    db.prepare("INSERT INTO messages (user_id, role, content) VALUES (?, 'user', 'merhaba')").run(target.id);
    db.prepare("INSERT INTO agent_drafts (user_id, kind, payload_json) VALUES (?, 'program_creation', '{}')").run(target.id);
    db.prepare("INSERT INTO feedback (user_id, context, rating, comment) VALUES (?, 'program', 'good', 'iyi')").run(target.id);
    db.prepare("INSERT INTO interaction_logs (user_id, event_type) VALUES (?, 'text_message')").run(target.id);
    db.prepare("INSERT INTO usage_daily (day, user_id, count) VALUES ('2026-01-01', ?, 7)").run(target.id);
    db.prepare("INSERT INTO workout_logs (user_id, performed_on, exercise_name, sets, reps) VALUES (?, '2026-01-01', 'Squat', 3, 5)").run(target.id);
    db.prepare("INSERT INTO conversation_sessions (user_id, started_at, last_activity_at) VALUES (?, '2026-01-01', '2026-01-01')").run(target.id);
  }

  const reply = runUserCommand({ name: "/verimi_sil", args: ["Onayla"], userId: user.id });

  assert.match(reply, /Verilerin silindi/);
  for (const table of ["user_profiles", "workout_programs", "messages", "agent_drafts", "feedback", "interaction_logs", "conversation_sessions", "workout_logs", "user_memory"]) {
    assert.equal(countRows(table, user.id), 0, table);
  }
  for (const table of ["user_profiles", "workout_programs", "messages", "agent_drafts", "feedback", "interaction_logs", "conversation_sessions", "workout_logs", "user_memory"]) {
    assert.equal(countRows(table, bystander.id), 1, table);
  }
  // Kullanici kaydi ve gunluk sayac kalir: silme, mesaj limitini sifirlamanin yolu degildir.
  assert.equal(countRows("usage_daily", user.id), 1);
  const remaining = db.prepare("SELECT telegram_user_id, display_name FROM users WHERE id = ?").get(user.id);
  assert.equal(remaining.display_name, null);
  assert.equal(getOrCreateUser({ id: Number(remaining.telegram_user_id), first_name: "Yeni" }).display_name, "Yeni");
});

test("/verimi_sil onayla for an unknown user reports that nothing is stored", () => {
  assert.match(runUserCommand({ name: "/verimi_sil", args: ["onayla"], userId: null }), /kayitli veri yok/i);
});

test("the agent can read the saved active program through its tool", async () => {
  const user = newUser();
  const execute = createCoachToolExecutor(user.id, { database: getDb() });

  const missing = await execute("get_active_program", {});
  assert.equal(missing.status, "not_found");
  assert.match(missing.instruction, /uydurma/i);

  saveProgram(user.id);
  const found = await execute("get_active_program", {});
  assert.equal(found.status, "found");
  assert.match(found.program_text, /Barbell Bench Press: 3 set x 8-10/);
  assert.doesNotMatch(found.program_text, /Analiz/);
  assert.match(found.created_at, /^\d{4}-\d{2}-\d{2}/);

  assert.deepEqual(await execute("get_active_program", { extra: true }), { status: "error", error: "Gecersiz arac argumanlari." });
});
