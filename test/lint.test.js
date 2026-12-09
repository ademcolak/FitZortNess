import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { lintTree } from "../scripts/lint.js";

test("lint reports syntax errors, debugger statements and focused tests, and passes clean files", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "fitzortness-lint-"));
  try {
    fs.mkdirSync(path.join(root, "src", "nested"), { recursive: true });
    fs.mkdirSync(path.join(root, "test"));
    fs.writeFileSync(path.join(root, "src", "ok.js"), "export const value = await Promise.resolve(1);\n");
    fs.writeFileSync(path.join(root, "src", "notes.txt"), "const = ;\n");
    assert.deepEqual(lintTree(root), { files: 1, failures: [] });

    fs.writeFileSync(path.join(root, "src", "nested", "broken.js"), "const = ;\n");
    fs.writeFileSync(path.join(root, "src", "paused.js"), "export function f() {\n  debugger;\n}\n");
    fs.writeFileSync(path.join(root, "test", "focused.test.js"), `import test from "node:test";\ntest.${"only"}("x", () => {});\n`);

    const { files, failures } = lintTree(root);
    assert.equal(files, 4);
    assert.deepEqual(failures.map((line) => line.replaceAll("\\", "/")).sort(), [
      "src/nested/broken.js: SyntaxError: Unexpected token '='",
      "src/paused.js: debugger ifadesi",
      "test/focused.test.js: .only ile daraltilmis test"
    ]);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
