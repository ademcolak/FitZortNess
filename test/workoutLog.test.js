import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "fitzortness-workout-log-"));
process.env.DB_PATH = path.join(tempDir, "test.db");

const { getDb, getOrCreateUser } = await import("../src/db.js");
const { logWorkout, getRecentWorkoutLogs, getWeeklyWorkoutTotals, formatWorkoutLogSummary } = await import("../src/workoutLog.js");
const { runUserCommand } = await import("../src/userCommands.js");
const { createCoachToolExecutor } = await import("../src/coachTools.js");
const { deleteUserData } = await import("../src/userData.js");

const TODAY = "2026-03-10";
let nextTelegramId = 5000;
const newUser = () => getOrCreateUser({ id: nextTelegramId++, first_name: "Test" });
const rowsOf = (userId) => getDb().prepare("SELECT performed_on, exercise_name, sets, reps, weight_kg FROM workout_logs WHERE user_id = ? ORDER BY id").all(userId).map((row) => ({ ...row }));

test.after(() => {
  getDb().close();
  fs.rmSync(tempDir, { recursive: true, force: true });
});

test("a workout is stored with date, exercise, sets, reps and weight", () => {
  const user = newUser();
  const result = logWorkout(user.id, {
    entries: [
      { exercise_name: "  Bench   Press ", sets: 3, reps: 8, weight_kg: 60 },
      { exercise_name: "Plank", sets: 3, reps: 30 }
    ]
  }, { today: TODAY });

  assert.equal(result.ok, true);
  assert.equal(result.date, TODAY);
  assert.deepEqual(rowsOf(user.id), [
    { performed_on: TODAY, exercise_name: "Bench Press", sets: 3, reps: 8, weight_kg: 60 },
    { performed_on: TODAY, exercise_name: "Plank", sets: 3, reps: 30, weight_kg: null }
  ]);
});

test("days_ago moves the entry to an earlier calendar day across a month boundary", () => {
  const user = newUser();
  const result = logWorkout(user.id, { entries: [{ exercise_name: "Squat", sets: 5, reps: 5, weight_kg: 82.5 }], daysAgo: 10 }, { today: TODAY });

  assert.equal(result.date, "2026-02-28");
  assert.equal(rowsOf(user.id)[0].performed_on, "2026-02-28");
});

test("one invalid entry rejects the whole workout and stores nothing", () => {
  const user = newUser();
  const invalidInputs = [
    { entries: [] },
    { entries: [{ exercise_name: "Squat", sets: 0, reps: 5 }] },
    { entries: [{ exercise_name: "Squat", sets: 3, reps: 5 }, { exercise_name: "Row", sets: 3, reps: 0 }] },
    { entries: [{ exercise_name: "Squat", sets: 3, reps: 5, weight_kg: -5 }] },
    { entries: [{ exercise_name: "S", sets: 3, reps: 5 }] },
    { entries: [{ exercise_name: "Squat", sets: 2.5, reps: 5 }] },
    { entries: [{ exercise_name: "Squat", sets: 3, reps: 5 }], daysAgo: -1 },
    { entries: [{ exercise_name: "Squat", sets: 3, reps: 5 }], daysAgo: 31 }
  ];
  for (const input of invalidInputs) {
    const result = logWorkout(user.id, input, { today: TODAY });
    assert.equal(result.ok, false, JSON.stringify(input));
    assert.ok(result.error);
  }
  assert.deepEqual(rowsOf(user.id), []);
});

test("/gunluk explains how to log when nothing is recorded", () => {
  const user = newUser();
  for (const userId of [user.id, null]) {
    assert.match(runUserCommand({ name: "/gunluk", userId, today: TODAY }), /Henuz antrenman kaydin yok/);
  }
});

test("/gunluk summarises the latest workout days newest first with weekly totals", () => {
  const user = newUser();
  logWorkout(user.id, { entries: [{ exercise_name: "Deadlift", sets: 3, reps: 5, weight_kg: 100 }], daysAgo: 20 }, { today: TODAY });
  logWorkout(user.id, { entries: [{ exercise_name: "Squat", sets: 4, reps: 6, weight_kg: 80 }], daysAgo: 2 }, { today: TODAY });
  logWorkout(user.id, { entries: [{ exercise_name: "Bench Press", sets: 3, reps: 8, weight_kg: 62.5 }, { exercise_name: "Pull-up", sets: 3, reps: 10 }] }, { today: TODAY });

  assert.equal(runUserCommand({ name: "/gunluk", userId: user.id, today: TODAY }), [
    "Antrenman gunlugun (son 5 antrenman gunu):",
    "",
    "2026-03-10",
    "- Bench Press: 3 set x 8 tekrar, 62.5 kg",
    "- Pull-up: 3 set x 10 tekrar",
    "",
    "2026-03-08",
    "- Squat: 4 set x 6 tekrar, 80 kg",
    "",
    "2026-02-18",
    "- Deadlift: 3 set x 5 tekrar, 100 kg",
    "",
    "Son 7 gun: 2 antrenman gunu, 10 set."
  ].join("\n"));
});

test("only the five most recent workout days are listed and other users stay invisible", () => {
  const user = newUser();
  const other = newUser();
  for (let daysAgo = 0; daysAgo < 7; daysAgo += 1) {
    logWorkout(user.id, { entries: [{ exercise_name: `Hareket ${daysAgo}`, sets: 1, reps: 10 }], daysAgo }, { today: TODAY });
  }
  logWorkout(other.id, { entries: [{ exercise_name: "Baskasinin Hareketi", sets: 9, reps: 9 }] }, { today: TODAY });

  const rows = getRecentWorkoutLogs(user.id);
  assert.deepEqual(rows.map((row) => row.exercise_name), ["Hareket 0", "Hareket 1", "Hareket 2", "Hareket 3", "Hareket 4"]);
  assert.deepEqual(getWeeklyWorkoutTotals(user.id, { today: TODAY }), { days: 7, sets: 7 });
  assert.doesNotMatch(formatWorkoutLogSummary(rows, getWeeklyWorkoutTotals(user.id, { today: TODAY })), /Baskasinin/);
});

test("the log_workout tool stores what the user reported and confirms it", async () => {
  const user = newUser();
  const execute = createCoachToolExecutor(user.id, { database: getDb() });

  const result = await execute("log_workout", { entries: [{ exercise_name: "Bench Press", sets: 3, reps: 8, weight_kg: 60 }] });

  assert.equal(result.status, "logged");
  assert.match(result.date, /^\d{4}-\d{2}-\d{2}$/);
  assert.deepEqual(result.logged, ["Bench Press: 3 set x 8 tekrar, 60 kg"]);
  assert.equal(rowsOf(user.id).length, 1);
  assert.match(runUserCommand({ name: "/gunluk", userId: user.id }), /Bench Press: 3 set x 8 tekrar, 60 kg/);
});

test("the log_workout tool rejects incomplete or out-of-range arguments without writing", async () => {
  const user = newUser();
  const execute = createCoachToolExecutor(user.id, { database: getDb() });
  const rejected = { status: "error", error: "Gecersiz arac argumanlari." };

  assert.deepEqual(await execute("log_workout", {}), rejected);
  assert.deepEqual(await execute("log_workout", { entries: [] }), rejected);
  assert.deepEqual(await execute("log_workout", { entries: [{ exercise_name: "Squat", sets: 3 }] }), rejected);
  assert.deepEqual(await execute("log_workout", { entries: [{ exercise_name: "Squat", sets: 3, reps: 5 }], days_ago: 45 }), rejected);
  assert.deepEqual(rowsOf(user.id), []);
});

test("deleting a user's data removes the workout log too", () => {
  const user = newUser();
  logWorkout(user.id, { entries: [{ exercise_name: "Squat", sets: 3, reps: 5 }] }, { today: TODAY });

  deleteUserData(user.id);

  assert.deepEqual(rowsOf(user.id), []);
});

test("the workout log table is added to an existing database by migration", async () => {
  const { DatabaseSync } = await import("node:sqlite");
  const { migrate } = await import("../src/db.js");
  const legacy = new DatabaseSync(":memory:");
  legacy.exec("CREATE TABLE users (id INTEGER PRIMARY KEY AUTOINCREMENT, telegram_user_id TEXT NOT NULL UNIQUE, display_name TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)");

  migrate(legacy);
  migrate(legacy);

  const columns = legacy.prepare("PRAGMA table_info(workout_logs)").all().map((row) => row.name);
  assert.deepEqual(columns, ["id", "user_id", "performed_on", "exercise_name", "sets", "reps", "weight_kg", "created_at"]);
  legacy.close();
});
