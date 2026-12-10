import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { backupDatabase } from "../scripts/backup.js";

function tempDb(t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "fitzortness-backup-"));
  const source = path.join(directory, "live.db");
  const live = new DatabaseSync(source);
  t.after(() => {
    live.close();
    fs.rmSync(directory, { recursive: true, force: true });
  });
  live.exec("CREATE TABLE notes (text TEXT); INSERT INTO notes VALUES ('a'), ('b');");
  return { directory, source, live, backups: path.join(directory, "backups") };
}

function noteCount(file) {
  const database = new DatabaseSync(file, { readOnly: true });
  try {
    assert.equal(database.prepare("PRAGMA integrity_check").get().integrity_check, "ok");
    return database.prepare("SELECT COUNT(*) AS count FROM notes").get().count;
  } finally {
    database.close();
  }
}

test("a backup taken while another connection is mid-write holds the committed rows only", async (t) => {
  const { source, live, backups } = tempDb(t);
  live.exec("BEGIN; INSERT INTO notes VALUES ('yarim')");

  const { file, removed } = await backupDatabase({ source, directory: backups, now: new Date("2026-12-10T09:08:07Z") });
  live.exec("COMMIT");

  assert.equal(path.basename(file), "fitzortness-20261210-090807.db");
  assert.deepEqual(removed, []);
  assert.equal(noteCount(file), 2);
  assert.equal(noteCount(source), 3);
  assert.deepEqual(fs.readdirSync(backups), ["fitzortness-20261210-090807.db"]);
});

test("only the newest N backups are kept and files the script did not write are left alone", async (t) => {
  const { source, backups } = tempDb(t);
  fs.mkdirSync(backups);
  for (const name of ["fitzortness.db", "notlar.db", "fitzortness-20200101-000000.db.partial"]) fs.writeFileSync(path.join(backups, name), "dokunma");

  for (const day of ["07", "08", "09"]) await backupDatabase({ source, directory: backups, keep: 2, now: new Date(`2026-12-${day}T03:00:00Z`) });

  assert.deepEqual(fs.readdirSync(backups).sort(), [
    "fitzortness-20200101-000000.db.partial",
    "fitzortness-20261208-030000.db",
    "fitzortness-20261209-030000.db",
    "fitzortness.db",
    "notlar.db"
  ]);
});

test("a missing database or a keep count below one fails without writing anything", async (t) => {
  const { directory, source, backups } = tempDb(t);

  await assert.rejects(backupDatabase({ source: path.join(directory, "yok.db"), directory: backups }), /Veritabani bulunamadi/);
  await assert.rejects(backupDatabase({ source, directory: backups, keep: 0 }), /en az 1/);
  assert.equal(fs.existsSync(backups), false);
  assert.equal(fs.existsSync(path.join(directory, "yok.db")), false);
});

test("the backup script reads the database and target from the environment, arguments override them", (t) => {
  const { directory, source, backups } = tempDb(t);
  const run = (...args) => spawnSync(process.execPath, [path.resolve("scripts/backup.js"), ...args], {
    cwd: directory,
    encoding: "utf8",
    env: { ...process.env, DB_PATH: source, BACKUP_DIR: backups, BACKUP_KEEP: "3" }
  });

  const fromEnv = run();
  assert.equal(fromEnv.status, 0, fromEnv.stderr);
  assert.match(fromEnv.stdout, /Yedek alindi: /);
  assert.equal(fs.readdirSync(backups).length, 1);
  assert.equal(noteCount(path.join(backups, fs.readdirSync(backups)[0])), 2);

  const other = path.join(directory, "baska");
  assert.equal(run(other, "1").status, 0);
  assert.equal(fs.readdirSync(other).length, 1);

  const invalid = run(other, "sifir");
  assert.equal(invalid.status, 1);
  assert.match(invalid.stderr, /Yedek alinamadi/);
});
