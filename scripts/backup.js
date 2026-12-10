// Veritabani yedegi: SQLite'in cevrimici yedekleme API'si (node:sqlite backup) ile alinir; bot calisirken de tutarlidir.
// Kullanim: npm run backup -- [hedef klasor] [saklanacak yedek sayisi]
import fs from "node:fs";
import path from "node:path";
import { backup, DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

// Eski yedek silerken yalniz bu betigin yazdigi adlar eslesir; klasordeki baska hicbir dosyaya dokunulmaz.
const BACKUP_NAME = /^fitzortness-\d{8}-\d{6}\.db$/;

export async function backupDatabase({ source, directory, keep = 14, now = new Date() }) {
  if (!Number.isInteger(keep) || keep < 1) throw new Error("Saklanacak yedek sayisi en az 1 olmali.");
  if (!fs.existsSync(source)) throw new Error(`Veritabani bulunamadi: ${source}`);
  fs.mkdirSync(directory, { recursive: true });

  // Ad UTC zamanini tasir: fitzortness-YYYYAAGG-SSDDSS.db
  const stamp = now.toISOString().replace(/[-:]/g, "").replace("T", "-").slice(0, 15);
  const file = path.join(directory, `fitzortness-${stamp}.db`);
  // Yarim kalan kopya yedek sayilmasin diye once baska adla yazilir, dogrulaninca yeniden adlandirilir.
  const partial = `${file}.partial`;
  try {
    const database = new DatabaseSync(source, { readOnly: true });
    try {
      await backup(database, partial);
    } finally {
      database.close();
    }
    const copy = new DatabaseSync(partial, { readOnly: true });
    let check;
    try {
      check = copy.prepare("PRAGMA integrity_check").get().integrity_check;
    } finally {
      copy.close();
    }
    if (check !== "ok") throw new Error(`Yedek butunluk kontrolunden gecmedi: ${check}`);
    fs.renameSync(partial, file);
  } catch (error) {
    fs.rmSync(partial, { force: true });
    throw error;
  }

  const removed = fs.readdirSync(directory).filter((name) => BACKUP_NAME.test(name)).sort().slice(0, -keep);
  for (const name of removed) fs.rmSync(path.join(directory, name));
  return { file, removed };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { config } = await import("../src/config.js");
  const [directory = config.backupDir, keep = config.backupKeep] = process.argv.slice(2);
  try {
    const result = await backupDatabase({ source: config.dbPath, directory: path.resolve(directory), keep: Number(keep) });
    console.log(`Yedek alindi: ${result.file}` + (result.removed.length ? ` (${result.removed.length} eski yedek silindi)` : ""));
  } catch (error) {
    console.error(`Yedek alinamadi: ${error.message}`);
    process.exit(1);
  }
}
