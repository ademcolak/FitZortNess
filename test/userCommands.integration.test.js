import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";

const DB_MODULE = pathToFileURL(path.resolve("src/db.js")).href;
const BOT_MODULE = pathToFileURL(path.resolve("src/bot.js")).href;

// now: surecin saatini sabitler (ISO an). usageDay: o gun icin hazir bir sayac satiri ekler.
function runCommands(messages, { chatType = "private", seed = false, adminUserIds = "999", now = null, usageDay = null } = {}) {
  const directory = mkdtempSync(path.join(tmpdir(), "fitzortness-user-command-"));
  const script = `
    if (${JSON.stringify(now)}) (await import("node:test")).mock.timers.enable({ apis: ["Date"], now: new Date(${JSON.stringify(now)}) });
    const sent = [];
    const otherRequests = [];
    globalThis.fetch = async (url, options = {}) => {
      if (String(url).includes("/sendMessage")) sent.push(JSON.parse(options.body || "{}").text);
      else otherRequests.push(String(url).replace(/bot[^/]+/, "bot"));
      return new Response(JSON.stringify({ ok: true, result: {} }), { status: 200 });
    };
    const { getDb, getOrCreateUser } = await import(${JSON.stringify(DB_MODULE)});
    const from = { id: 123, first_name: "Test" };
    if (${seed}) {
      const user = getOrCreateUser(from);
      getDb().prepare("INSERT INTO user_profiles (user_id, goal, level, days_per_week, equipment_json, injuries_json) VALUES (?, 'strength', 'beginner', 3, '[\\"dumbbell\\"]', '[]')").run(user.id);
      getDb().prepare("INSERT INTO workout_programs (user_id, program_json, active) VALUES (?, ?, 1)").run(user.id, JSON.stringify({
        days_per_week: 3,
        days: [{ name: "Gun 1", exercises: [{ exercise: { name: "Goblet Squat" }, sets: 3, reps: "10" }] }]
      }));
    }
    if (${JSON.stringify(usageDay)}) getDb().prepare("INSERT INTO usage_daily (day, user_id, count) VALUES (?, ?, 4)").run(${JSON.stringify(usageDay)}, getOrCreateUser(from).id);
    const { handleMessage } = await import(${JSON.stringify(BOT_MODULE)});
    for (const text of ${JSON.stringify(messages)}) {
      await handleMessage({ chat: { id: 1, type: ${JSON.stringify(chatType)} }, from, text });
    }
    const count = (table) => getDb().prepare("SELECT COUNT(*) AS count FROM " + table).get().count;
    console.log(JSON.stringify({
      sent,
      otherRequests,
      users: count("users"),
      profiles: count("user_profiles"),
      programs: count("workout_programs"),
      workoutLogs: count("workout_logs"),
      usageDays: getDb().prepare("SELECT day FROM usage_daily WHERE count > 0 ORDER BY day").all().map((row) => row.day),
      messages: count("messages"),
      interactions: count("interaction_logs"),
      usage: getDb().prepare("SELECT COALESCE(SUM(count), 0) AS count FROM usage_daily").get().count
    }));
  `;

  try {
    const { LLM_BASE_URL, LLM_API_KEY, OPENAI_API_KEY, ...env } = process.env;
    const output = execFileSync(process.execPath, ["--input-type=module", "-e", script], {
      // Gecici klasorde calisir: yerel .env ve allowlist dosyalari teste karismaz.
      cwd: directory,
      encoding: "utf8",
      env: {
        ...env,
        DB_PATH: path.join(directory, "test.db"),
        TELEGRAM_BOT_TOKEN: "123:test-token",
        TELEGRAM_ALLOWED_USER_IDS: "123",
        TELEGRAM_ADMIN_USER_IDS: adminUserIds,
        TELEGRAM_ALLOW_ALL: "false"
      }
    });
    return JSON.parse(output.trim().split(/\r?\n/).at(-1));
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

test("/help shows the user commands without creating a user or spending the daily limit", () => {
  const result = runCommands(["/help"]);

  assert.equal(result.sent.length, 1);
  assert.match(result.sent[0], /\/program - /);
  assert.match(result.sent[0], /\/profil - /);
  assert.match(result.sent[0], /\/verimi_sil - /);
  assert.doesNotMatch(result.sent[0], /admin/i);
  assert.equal(result.users, 0);
  assert.equal(result.usage, 0);
});

test("/program and /profil answer a first-time user without creating records", () => {
  const result = runCommands(["/program", "/profil"]);

  assert.match(result.sent[0], /aktif programin yok/i);
  assert.match(result.sent[1], /Kayitli profilin yok/);
  assert.equal(result.users, 0);
  assert.equal(result.interactions, 0);
});

test("/program and /profil show the stored program and profile", () => {
  const result = runCommands(["/program", "/profil@FitZortNessBot"], { seed: true });

  assert.match(result.sent[0], /Goblet Squat: 3 set x 10/);
  assert.match(result.sent[1], /- Hedef: kuvvet/);
  assert.match(result.sent[1], /- Ekipman: dumbbell/);
  assert.match(result.sent[1], /- Kisit\/sakatlik: yok/);
  assert.equal(result.messages, 0);
  assert.equal(result.usage, 0);
  assert.deepEqual(result.otherRequests, []);
});

test("/profil corrects a field in a private chat, without a model call or a usage count", () => {
  const result = runCommands(["/profil gun 5", "/profil"], { seed: true });

  assert.match(result.sent[0], /^Profil guncellendi/);
  assert.match(result.sent[1], /- Haftalik antrenman gunu: 5/);
  assert.equal(result.profiles, 1);
  assert.equal(result.usage, 0);
  assert.equal(result.messages, 0);
  assert.deepEqual(result.otherRequests, []);
});

test("/profil corrections are refused in a group and create nothing for a first-time user", () => {
  const group = runCommands(["/profil gun 5"], { seed: true, chatType: "group" });
  assert.match(group.sent[0], /yalnizca ozel sohbette/);

  const firstTime = runCommands(["/profil gun 5"]);
  assert.match(firstTime.sent[0], /Kayitli profilin yok/);
  assert.equal(firstTime.users, 0);
  assert.equal(firstTime.profiles, 0);
});

test("/verimi_sil deletes only after the second, explicit step", () => {
  const firstStep = runCommands(["/verimi_sil"], { seed: true });
  assert.match(firstStep.sent[0], /\/verimi_sil onayla/);
  assert.equal(firstStep.profiles, 1);
  assert.equal(firstStep.programs, 1);

  const confirmed = runCommands(["/verimi_sil", "/verimi_sil onayla", "/program"], { seed: true });
  assert.match(confirmed.sent[1], /Verilerin silindi/);
  assert.match(confirmed.sent[2], /aktif programin yok/i);
  assert.equal(confirmed.profiles, 0);
  assert.equal(confirmed.programs, 0);
  assert.equal(confirmed.users, 1);
});

test("/kaydet logs a workout without a model and /gunluk shows it", () => {
  const result = runCommands(["/kaydet", "/kaydet bench press 3x8 60", "/kaydet squat 0x5", "/gunluk"]);

  assert.match(result.sent[0], /Kullanim: \/kaydet/);
  assert.match(result.sent[1], /^Kaydedildi \(\d{4}-\d{2}-\d{2}\):\n- bench press: 3 set x 8 tekrar, 60 kg/);
  assert.match(result.sent[2], /^Kaydedilmedi\./);
  assert.match(result.sent[3], /- bench press: 3 set x 8 tekrar, 60 kg/);
  assert.equal(result.workoutLogs, 1);
  assert.equal(result.users, 1);
  assert.equal(result.usage, 0);
  assert.equal(result.messages, 0);
  assert.deepEqual(result.otherRequests, []);
});

test("/kaydet without arguments does not create a user and is refused in a group chat", () => {
  assert.equal(runCommands(["/kaydet"]).users, 0);

  const group = runCommands(["/kaydet bench press 3x8 60"], { chatType: "group" });
  assert.match(group.sent[0], /yalnizca ozel sohbette/);
  assert.equal(group.workoutLogs, 0);
  assert.equal(group.users, 0);
});

test("/geri_al removes the last logged row, creates no user and is refused in a group chat", () => {
  const result = runCommands(["/kaydet squat 5x5 80; plank 3x30", "/geri_al", "/gunluk"]);
  assert.match(result.sent[1], /^Silindi \(\d{4}-\d{2}-\d{2}\):\n- plank: 3 set x 30 tekrar/);
  assert.match(result.sent[2], /- squat: 5 set x 5 tekrar, 80 kg/);
  assert.doesNotMatch(result.sent[2], /plank/);
  assert.equal(result.workoutLogs, 1);
  assert.equal(result.usage, 0);

  const stranger = runCommands(["/geri_al"]);
  assert.match(stranger.sent[0], /Silinecek antrenman kaydin yok/);
  assert.equal(stranger.users, 0);

  const group = runCommands(["/geri_al"], { chatType: "group" });
  assert.match(group.sent[0], /yalnizca ozel sohbette/);
});

test("the workout log and the daily limit counter use the Europe/Istanbul day", () => {
  // 21:30 UTC = Turkiye'de ertesi gun 00:30.
  const now = "2026-03-10T21:30:00Z";
  const result = runCommands(["merhaba", "/kaydet bench press 3x8 60"], { now });

  assert.deepEqual(result.usageDays, ["2026-03-11"]);
  assert.match(result.sent.at(-1), /^Kaydedildi \(2026-03-11\):/);

  const admin = runCommands(["/admin_usage"], { now, adminUserIds: "123", usageDay: "2026-03-11" });
  assert.match(admin.sent.at(-1), /\| 4$/);
  const utcDayRow = runCommands(["/admin_usage"], { now, adminUserIds: "123", usageDay: "2026-03-10" });
  assert.match(utcDayRow.sent.at(-1), /Bugun kullanim yok/);
});

test("personal-data commands are refused in a group chat", () => {
  const result = runCommands(["/program", "/profil", "/verimi_sil onayla"], { chatType: "group", seed: true });

  assert.equal(result.sent.length, 3);
  for (const reply of result.sent) assert.match(reply, /yalnizca ozel sohbette/);
  assert.equal(result.profiles, 1);
  assert.equal(result.programs, 1);
});

test("unknown slash commands stay silent", () => {
  const result = runCommands(["/profile", "/reset", "/admin_users"]);

  assert.deepEqual(result.sent, []);
  assert.equal(result.users, 0);
});

test("an admin can use the user commands and sees both lists in /help", () => {
  const result = runCommands(["/help", "/program"], { adminUserIds: "123", seed: true });
  const help = result.sent.find((text) => /Admin komutlari/.test(text));

  assert.match(help, /\/program - /);
  assert.match(help, /\/admin_users/);
  assert.match(result.sent.at(-1), /Goblet Squat/);
});
