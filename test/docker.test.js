import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const lines = (file) => fs.readFileSync(new URL(`../${file}`, import.meta.url), "utf8")
  .split(/\r?\n/).map((line) => line.trim()).filter((line) => line && !line.startsWith("#"));

test(".dockerignore keeps secrets, user lists and runtime data out of the build context", () => {
  const patterns = lines(".dockerignore");
  for (const required of [".env*", "allowed-users.txt", "admin-users.txt", "data/", "backups/", "vendor/", ".git", ".beyin", "node_modules"]) {
    assert.ok(patterns.includes(required), `.dockerignore eksik: ${required}`);
  }
  // Tek istisna .env.example; baska bir "!" satiri gizli bir dosyayi geri getirebilir.
  assert.deepEqual(patterns.filter((line) => line.startsWith("!")), ["!.env.example"]);
});

test("Dockerfile copies named folders only and does not run as root", () => {
  const dockerfile = lines("Dockerfile");
  const copied = dockerfile.filter((line) => /^(COPY|ADD)\s/.test(line)).map((line) => line.split(/\s+/).slice(1, -1)).flat();
  assert.deepEqual(copied.sort(), ["knowledge", "media", "package-lock.json", "package.json", "scripts", "src"]);
  assert.ok(dockerfile.includes("USER node"));
});
