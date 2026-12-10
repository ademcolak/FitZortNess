import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "fitzortness-workout-log-"));
process.env.DB_PATH = path.join(tempDir, "test.db");

const { getDb, getOrCreateUser } = await import("../src/db.js");
const { logWorkout, parseWorkoutText, todayIso, getRecentWorkoutLogs, getWeeklyWorkoutTotals, getLoadSuggestions, formatWorkoutLogSummary } = await import("../src/workoutLog.js");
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

test("today is the Europe/Istanbul calendar day, not the UTC day", () => {
  assert.equal(todayIso(new Date("2026-03-10T20:59:59Z")), "2026-03-10");
  assert.equal(todayIso(new Date("2026-03-10T21:00:00Z")), "2026-03-11");
  assert.equal(todayIso(new Date("2026-12-31T22:30:00Z")), "2027-01-01");
  assert.equal(todayIso(new Date("2026-07-01T00:30:00Z")), "2026-07-01");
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

test("more than twenty entries in one call are rejected", () => {
  const user = newUser();
  const entries = Array.from({ length: 21 }, (_, index) => ({ exercise_name: `Hareket ${index}`, sets: 1, reps: 1 }));

  assert.equal(logWorkout(user.id, { entries }, { today: TODAY }).ok, false);
  assert.deepEqual(rowsOf(user.id), []);
});

test("a user can write at most 100 log rows in a rolling 24 hours, whichever day they are dated", () => {
  const user = newUser();
  const other = newUser();
  const seed = getDb().prepare("INSERT INTO workout_logs (user_id, performed_on, exercise_name, sets, reps, created_at) VALUES (?, ?, 'Squat', 1, 1, datetime('now', ?))");
  for (let index = 0; index < 95; index += 1) seed.run(user.id, TODAY, "-23 hours");
  for (let index = 0; index < 50; index += 1) seed.run(user.id, TODAY, "-25 hours");
  const entries = (count) => Array.from({ length: count }, () => ({ exercise_name: "Plank", sets: 1, reps: 30 }));

  const overflow = logWorkout(user.id, { entries: entries(6), daysAgo: 9 }, { today: TODAY });
  assert.equal(overflow.ok, false);
  assert.match(overflow.error, /en fazla 100 satir.*su an 95/);
  assert.equal(rowsOf(user.id).length, 145);

  assert.equal(logWorkout(user.id, { entries: entries(5), daysAgo: 9 }, { today: TODAY }).ok, true);
  assert.match(runUserCommand({ name: "/kaydet", args: ["plank", "3x30"], userId: user.id, today: TODAY }), /^Kaydedilmedi\. Gunluk kayit siniri/);
  assert.equal(rowsOf(user.id).length, 150);
  assert.equal(logWorkout(other.id, { entries: entries(1) }, { today: TODAY }).ok, true);

  runUserCommand({ name: "/geri_al", userId: user.id });
  assert.equal(logWorkout(user.id, { entries: entries(1) }, { today: TODAY }).ok, true);
});

test("workout text is parsed into entries and a day offset", () => {
  assert.deepEqual(parseWorkoutText("bench press 3x8 60"), { entries: [{ exercise_name: "bench press", sets: 3, reps: 8, weight_kg: 60 }], daysAgo: 0 });
  assert.deepEqual(parseWorkoutText("Squat 5 X 5 82,5kg; plank 3x30 dün"), {
    entries: [{ exercise_name: "Squat", sets: 5, reps: 5, weight_kg: 82.5 }, { exercise_name: "plank", sets: 3, reps: 30, weight_kg: null }],
    daysAgo: 1
  });
  assert.equal(parseWorkoutText("row 3x10 40.5 kg 3 gun once").daysAgo, 3);
  assert.equal(parseWorkoutText("row 3x10 40 2 gün önce").entries[0].weight_kg, 40);
  assert.equal(parseWorkoutText("row 3x10 bugun").daysAgo, 0);
  for (const text of ["", "dun", "bench press", "bench press 3x", "3x8 60", "bench 3x8 60 70", "bench 60 3x8", "bench 60kg 3x8 dun", "bench 3x8; ; squat"]) {
    assert.equal(parseWorkoutText(text), null, text);
  }
});

test("/kaydet stores a workout without the model and applies the log_workout rules", () => {
  const user = newUser();

  assert.equal(runUserCommand({ name: "/kaydet", args: ["Bench", "Press", "3x8", "62,5;", "barfiks", "3x10", "dun"], userId: user.id, today: TODAY }), [
    "Kaydedildi (2026-03-09):",
    "- Bench Press: 3 set x 8 tekrar, 62.5 kg",
    "- barfiks: 3 set x 10 tekrar",
    "",
    "Kayitlarin ve yuk onerisi icin /gunluk. Yanlis girdiysen /geri_al son satiri siler."
  ].join("\n"));
  assert.equal(rowsOf(user.id).length, 2);

  for (const args of [[], ["bench", "press"], ["bench", "0x8"], ["bench", "3x8", "5000"], ["bench", "3x8", "45", "gun", "once"]]) {
    assert.match(runUserCommand({ name: "/kaydet", args, userId: user.id, today: TODAY }), /Kullanim: \/kaydet/, args.join(" "));
  }
  assert.match(runUserCommand({ name: "/kaydet", args: ["bench", "21x8"], userId: user.id, today: TODAY }), /^Kaydedilmedi\. bench: set sayisi 1-20 arasinda olmali\./);
  assert.match(runUserCommand({ name: "/kaydet", args: ["bench", "3x8"], userId: null, today: TODAY }), /^Kullanim/);
  assert.equal(rowsOf(user.id).length, 2);
});

test("/geri_al deletes only the caller's most recently written row, one row per call", () => {
  const user = newUser();
  const other = newUser();
  runUserCommand({ name: "/kaydet", args: ["squat", "5x5", "80;", "plank", "3x30", "dun"], userId: user.id, today: TODAY });
  runUserCommand({ name: "/kaydet", args: ["row", "3x8", "40"], userId: other.id, today: TODAY });

  assert.equal(runUserCommand({ name: "/geri_al", userId: user.id }), [
    "Silindi (2026-03-09):",
    "- plank: 3 set x 30 tekrar",
    "",
    "Bir onceki satiri da silmek icin yeniden /geri_al yaz."
  ].join("\n"));
  assert.deepEqual(rowsOf(user.id).map((row) => row.exercise_name), ["squat"]);

  assert.match(runUserCommand({ name: "/geri_al", userId: user.id }), /^Silindi \(2026-03-09\):\n- squat: 5 set x 5 tekrar, 80 kg/);
  for (const userId of [user.id, null]) assert.equal(runUserCommand({ name: "/geri_al", userId }), "Silinecek antrenman kaydin yok.");
  assert.equal(rowsOf(other.id).length, 1);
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
    "Son 7 gun: 2 antrenman gunu, 10 set.",
    "Onceki 7 gun: 0 antrenman gunu, 0 set.",
    "",
    "Yuk onerisi icin ayni agirlikli hareketin iki ayri gunde kaydi gerekiyor."
  ].join("\n"));
});

test("/gunluk compares the last two weeks and the active program's weekly target", () => {
  const user = newUser();
  getDb().prepare("INSERT INTO workout_programs (user_id, program_json, active) VALUES (?, ?, 1)").run(user.id, JSON.stringify({ days_per_week: 3, days: [] }));
  logWorkout(user.id, { entries: [{ exercise_name: "Squat", sets: 4, reps: 6, weight_kg: 80 }], daysAgo: 7 }, { today: TODAY });
  logWorkout(user.id, { entries: [{ exercise_name: "Squat", sets: 3, reps: 6, weight_kg: 80 }], daysAgo: 6 }, { today: TODAY });
  logWorkout(user.id, { entries: [{ exercise_name: "Row", sets: 2, reps: 10, weight_kg: 40 }] }, { today: TODAY });

  const reply = runUserCommand({ name: "/gunluk", userId: user.id, today: TODAY });

  assert.match(reply, /Son 7 gun: 2 antrenman gunu, 5 set\.\nOnceki 7 gun: 1 antrenman gunu, 4 set\.\nProgram hedefi haftada 3 gun: son 7 gunde 2\/3\./);
});

test("load suggestions compare the heaviest set of an exercise's last two workout days", () => {
  const user = newUser();
  const log = (daysAgo, ...entries) => logWorkout(user.id, { entries: entries.map(([exercise_name, sets, reps, weight_kg]) => ({ exercise_name, sets, reps, weight_kg })), daysAgo }, { today: TODAY });
  // Tekrarlar korundu: artir. Hafif isinma seti ve harf farki sonucu degistirmez.
  log(5, ["Bench Press", 3, 8, 60]);
  log(1, ["bench press", 1, 10, 40], ["Bench Press", 3, 8, 60]);
  // Tekrar dustu: ayni yukte kal.
  log(4, ["Squat", 3, 5, 100]);
  log(0, ["Squat", 3, 4, 100]);
  // Yuk zaten artti: bekle.
  log(6, ["Barbell Row", 3, 8, 50]);
  log(2, ["Barbell Row", 3, 6, 52.5]);
  // Yuk dustu.
  log(6, ["Overhead Press", 3, 6, 40]);
  log(2, ["Overhead Press", 3, 8, 35]);
  // Hafif yukte adim 1 kg.
  log(5, ["Lateral Raise", 3, 12, 8]);
  log(1, ["Lateral Raise", 3, 13, 8]);
  // Oneri yok: tek kayit, vucut agirligi, son kaydi 7 gunden eski, onceki kaydi 28 gunden eski.
  log(0, ["Leg Press", 3, 10, 120]);
  log(3, ["Pull-up", 3, 8, null]);
  log(0, ["Pull-up", 3, 9, null]);
  log(12, ["Deadlift", 1, 5, 140]);
  log(8, ["Deadlift", 1, 5, 140]);
  log(29, ["Hip Thrust", 3, 8, 90]);
  log(0, ["Hip Thrust", 3, 8, 90]);

  assert.deepEqual(getLoadSuggestions(user.id, { today: TODAY }).sort(), [
    "Barbell Row: yuk 50 kg'dan 52.5 kg'a cikti; tekrarlar oturana kadar 52.5 kg'da kal.",
    "Bench Press: 60 kg'da 3 set x 8 tekrar iki antrenmandir tamam; siradakinde 62.5 kg dene.",
    "Lateral Raise: 8 kg'da 3 set x 13 tekrar iki antrenmandir tamam; siradakinde 9 kg dene.",
    "Overhead Press: 35 kg ile devam et; tekrarlar oturunca yeniden artir.",
    "Squat: 100 kg'da kal; once 3 set x 5 tekrari yeniden tamamla."
  ]);

  const reply = runUserCommand({ name: "/gunluk", userId: user.id, today: TODAY });
  assert.match(reply, /Yuk onerisi \(son iki kaydina gore\):\n- /);
  assert.match(reply, /- Bench Press: 60 kg'da 3 set x 8 tekrar iki antrenmandir tamam; siradakinde 62\.5 kg dene\./);
  assert.match(reply, /Agri ya da form bozulmasi varsa yuku artirma\.$/);
});

test("load suggestions treat known aliases of one exercise as the same exercise", () => {
  const user = newUser();
  const log = (daysAgo, exercise_name, weight_kg) => logWorkout(user.id, { entries: [{ exercise_name, sets: 3, reps: 8, weight_kg }], daysAgo }, { today: TODAY });
  log(3, "bench", 60);
  log(0, "Bench  Press", 60);
  log(3, "incline bench", 40);
  log(0, "bb row", 50);

  assert.deepEqual(getLoadSuggestions(user.id, { today: TODAY }), [
    "Bench Press: 60 kg'da 3 set x 8 tekrar iki antrenmandir tamam; siradakinde 62.5 kg dene."
  ]);
  assert.deepEqual(rowsOf(user.id).map((row) => row.exercise_name), ["bench", "Bench Press", "incline bench", "bb row"]);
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
