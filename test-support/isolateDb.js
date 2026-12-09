// Testler gercek veritabanina (./data/fitzortness.db) dokunmasin diye,
// DB_PATH verilmemisse her test surecine gecici bir veritabani yolu atar.
// package.json "test" betigi bu dosyayi --import ile yukler.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

if (!process.env.DB_PATH) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fitzortness-test-"));
  process.env.DB_PATH = path.join(dir, "test.db");
}
