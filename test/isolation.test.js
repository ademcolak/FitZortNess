import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";

const CONFIG_MODULE = pathToFileURL(path.resolve("src/config.js")).href;
const inTmp = (file) => path.resolve(file).startsWith(os.tmpdir() + path.sep);

// "npm test" yerine dogrudan "node --test" ile kosulursa bu test kirmizi olur; config.js de o durumda yuklenmeyi reddeder.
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

// Sahte depo: yerel .env ve allowlist iceren gecici klasor. Ortamdan yalitim ve test baglami degiskenleri cikarilir.
function decoyRepo(t) {
  const decoy = fs.mkdtempSync(path.join(os.tmpdir(), "fitzortness-decoy-"));
  t.after(() => fs.rmSync(decoy, { recursive: true, force: true }));
  fs.writeFileSync(path.join(decoy, ".env"), "BOT_PERSONA=decoy-persona\n");
  fs.writeFileSync(path.join(decoy, "allowed-users.txt"), "424242\n");
  const { NODE_TEST_CONTEXT, ENV_FILE, DB_PATH, TELEGRAM_ALLOWED_USER_IDS_FILE, TELEGRAM_ALLOWED_USER_IDS, BOT_PERSONA, ...env } = process.env;
  return { decoy, env };
}

test("a test file run directly with node --test refuses to load config instead of reading the local .env", (t) => {
  const { decoy, env } = decoyRepo(t);
  const out = path.join(decoy, "out.json");
  fs.writeFileSync(path.join(decoy, "probe.test.js"), `
    import fs from "node:fs";
    let message = "";
    try { await import(${JSON.stringify(CONFIG_MODULE)}); } catch (error) { message = error.message; }
    fs.writeFileSync(${JSON.stringify(out)}, JSON.stringify({ message, context: process.env.NODE_TEST_CONTEXT || "", persona: process.env.BOT_PERSONA || "" }));
  `);

  execFileSync(process.execPath, ["--test", "probe.test.js"], { cwd: decoy, encoding: "utf8", env });
  const probe = JSON.parse(fs.readFileSync(out, "utf8"));

  assert.notEqual(probe.context, "", "Node bu surumde test surecine NODE_TEST_CONTEXT vermiyor");
  assert.match(probe.message, /Test yalitimi yuklenmedi/);
  assert.equal(probe.persona, "");
  assert.equal(fs.existsSync(path.join(decoy, "data")), false);
});

test("outside a test context config still reads the local .env, allowlist and default database path", (t) => {
  const { decoy, env } = decoyRepo(t);

  const output = execFileSync(process.execPath, ["--input-type=module", "-e", `
    const { config } = await import(${JSON.stringify(CONFIG_MODULE)});
    console.log(JSON.stringify({ dbPath: config.dbPath, persona: config.botPersona, allowed: config.allowedUserIds }));
  `], { cwd: decoy, encoding: "utf8", env });
  const config = JSON.parse(output);

  assert.equal(config.dbPath, path.join(fs.realpathSync(decoy), "data", "fitzortness.db"));
  assert.equal(config.persona, "decoy-persona");
  assert.deepEqual(config.allowed, ["424242"]);
});
