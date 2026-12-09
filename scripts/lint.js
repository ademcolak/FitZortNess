// Bagimliliksiz lint: her .js dosyasi icin sozdizimi kontrolu (node --check) ve
// unutulmus debugger / test.only aramasi. Stil ya da kullanilmayan degisken denetimi yapmaz.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOTS = ["src", "test", "test-support", "scripts"];
const FORBIDDEN = [
  [/^\s*debugger\b/m, "debugger ifadesi"],
  [/\b(?:test|it|describe)\.only\(/, ".only ile daraltilmis test"]
];

export function lintFile(file) {
  const problems = [];
  // node --check birden fazla dosya verilince yalnizca ilkini denetler; dosya basina bir surec gerekir.
  const check = spawnSync(process.execPath, ["--check", file], { encoding: "utf8" });
  if (check.status !== 0) problems.push(check.stderr.trim().split(/\r?\n/).find((line) => /Error/.test(line)) || "sozdizimi hatasi");
  const source = fs.readFileSync(file, "utf8");
  for (const [pattern, label] of FORBIDDEN) if (pattern.test(source)) problems.push(label);
  return problems;
}

export function lintTree(root, directories = ROOTS) {
  const failures = [];
  let files = 0;
  for (const directory of directories) {
    const absolute = path.join(root, directory);
    if (!fs.existsSync(absolute)) continue;
    for (const name of fs.readdirSync(absolute, { recursive: true })) {
      if (!name.endsWith(".js")) continue;
      files += 1;
      for (const problem of lintFile(path.join(absolute, name))) failures.push(`${path.join(directory, name)}: ${problem}`);
    }
  }
  return { files, failures };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { files, failures } = lintTree(process.cwd());
  for (const failure of failures) console.error(failure);
  console.log(`lint: ${files} dosya, ${failures.length} sorun`);
  if (failures.length) process.exit(1);
}
