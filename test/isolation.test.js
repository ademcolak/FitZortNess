import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";

const CONFIG_MODULE = pathToFileURL(path.resolve("src/config.js")).href;
const inTmp = (file) => path.resolve(file).startsWith(os.tmpdir() + path.sep);

// "npm test" yerine dogrudan "node --test" ile kosulursa bu test kirmizi olur: yalitim yuklenmemistir.
test("the test process points the database, .env and allowlist at temporary paths", () => {
  assert.ok(inTmp(process.env.DB_PATH || "."), "DB_PATH gecici klasorde degil; testleri npm test ile kos");
  assert.ok(inTmp(process.env.ENV_FILE || "."));
  assert.ok(inTmp(process.env.TELEGRAM_ALLOWED_USER_IDS_FILE || "."));
});

test("a child process started next to a local .env and allowlist reads neither", (t) => {
  const decoy = fs.mkdtempSync(path.join(os.tmpdir(), "fitzortness-decoy-"));
  t.after(() => fs.rmSync(decoy, { recursive: true, force: true }));
  fs.writeFileSync(path.join(decoy, ".env"), "BOT_PERSONA=decoy-persona\nTELEGRAM_ADMIN_USER_IDS=424242\n");
  fs.writeFileSync(path.join(decoy, "allowed-users.txt"), "424242\n");
  const { BOT_PERSONA, TELEGRAM_ADMIN_USER_IDS, TELEGRAM_ALLOWED_USER_IDS, ...env } = process.env;

  const output = execFileSync(process.execPath, ["--input-type=module", "-e", `
    const { config } = await import(${JSON.stringify(CONFIG_MODULE)});
    console.log(JSON.stringify({ dbPath: config.dbPath, persona: config.botPersona, admins: config.adminUserIds, allowed: config.allowedUserIds }));
  `], { cwd: decoy, encoding: "utf8", env });
  const config = JSON.parse(output);

  assert.ok(inTmp(config.dbPath));
  assert.equal(config.persona, "");
  assert.deepEqual(config.admins, []);
  assert.deepEqual(config.allowed, []);
});

test("an exported DB_PATH outside the temp folder is replaced by the isolation hook", () => {
  const hook = pathToFileURL(path.resolve("test-support/isolateDb.js")).href;
  const output = execFileSync(process.execPath, ["--import", hook, "-e", "console.log(process.env.DB_PATH)"], {
    encoding: "utf8",
    env: { ...process.env, DB_PATH: path.resolve("data/fitzortness.db") }
  });

  assert.ok(inTmp(output.trim()));
});
