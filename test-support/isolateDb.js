// Testler gercek veritabanina (./data/fitzortness.db), yerel .env dosyasina ve allowlist dosyasina dokunmasin diye
// her test surecine gecici yollar atar. package.json "test" betigi bu dosyayi --import ile yukler.
// Degerler ortam degiskeni oldugu icin testlerin actigi alt surecler de (cwd depo olsa bile) ayni yalitimi devralir.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

// Test kosucusundan devralinan gecici yol korunur; kabuktan gelen baska bir DB_PATH (gercek dosya olabilir) ezilir.
const inherited = process.env.DB_PATH ? path.resolve(process.env.DB_PATH) : "";
const dir = inherited.startsWith(os.tmpdir() + path.sep)
  ? path.dirname(inherited)
  : fs.mkdtempSync(path.join(os.tmpdir(), "fitzortness-test-"));
if (path.dirname(inherited) !== dir) process.env.DB_PATH = path.join(dir, "test.db");
process.env.ENV_FILE = path.join(dir, "no.env");
process.env.TELEGRAM_ALLOWED_USER_IDS_FILE = path.join(dir, "no-allowed-users.txt");
