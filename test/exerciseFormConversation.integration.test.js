import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";

const DB_MODULE = pathToFileURL(path.resolve("src/db.js")).href;
const BOT_MODULE = pathToFileURL(path.resolve("src/bot.js")).href;

const GIF_SHA256 = "5fcfa169459f6a97a2b76be7e368abb120278302c071c0aac0d39b16c532b8d2";
const MODEL_REPLY = "Bench press'te kurek kemiklerini geri al, ayaklarini sabitle ve bari kontrollu indir.";
const CREDIT_TEXT = [
  "Not: Animasyon genel gorsel referanstir; kisiye ozel teknik degerlendirme degildir.",
  "Medya: Example Author",
  "Kaynak: https://commons.wikimedia.org/wiki/File:Bench.gif",
  "Lisans: CC BY-SA 4.0 - https://creativecommons.org/licenses/by-sa/4.0/"
].join("\n");

function askAboutForm({ userMessage = "bench press nasil yapilir", approveAnimation = true, animationUploadFails = false, modelAvailable = true, modelFails = false } = {}) {
  const directory = mkdtempSync(path.join(tmpdir(), "fitzortness-exercise-form-"));
  const dbPath = path.join(directory, "test.db");
  const script = `
    const sent = [];
    const animationRequests = [];
    const toolOutputs = [];
    globalThis.fetch = async (url, options = {}) => {
      const target = String(url);
      if (target.includes("upload.wikimedia.org")) {
        return new Response(Buffer.from("GIF89a-approved-content"), { status: 200, headers: { "Content-Type": "image/gif" } });
      }
      if (target.includes("api.telegram.org")) {
        if (target.includes("/sendAnimation")) {
          animationRequests.push(target);
          if (${animationUploadFails}) return new Response("upload rejected", { status: 400 });
          return new Response(JSON.stringify({ ok: true, result: { animation: { file_id: "gif-file-id" } } }), { status: 200 });
        }
        const telegramBody = JSON.parse(options.body || "{}");
        if (target.includes("/sendMessage")) sent.push(telegramBody.text);
        return new Response(JSON.stringify({ ok: true, result: {} }), { status: 200 });
      }

      if (${modelFails}) return new Response("model down", { status: 500 });
      const body = JSON.parse(options.body || "{}");
      const outputs = (body.input || []).filter((item) => item.type === "function_call_output");
      if (!outputs.length) {
        return new Response(JSON.stringify({
          output: [{
            type: "function_call",
            call_id: "call_form",
            name: "explain_exercise_form",
            arguments: JSON.stringify({ exercise_name: "bench press" })
          }]
        }), { status: 200 });
      }
      toolOutputs.push(...outputs.map((item) => item.output));
      return new Response(JSON.stringify({ output_text: ${JSON.stringify(MODEL_REPLY)} }), { status: 200 });
    };

    const { getDb, getOrCreateUser } = await import(${JSON.stringify(DB_MODULE)});
    const database = getDb();
    database.prepare(\`
      INSERT INTO exercises (id, name, equipment, target, instructions_tr, secondary_muscles_json, raw_json)
      VALUES ('bench', 'Barbell Bench Press', 'barbell', 'pectorals', 'Kurek kemiklerini geriye al ve bari kontrollu indir.', '[]', '{}')
    \`).run();
    database.prepare(\`
      INSERT INTO exercise_metadata (exercise_id, movement_pattern, exercise_type, difficulty, metadata_status)
      VALUES ('bench', 'horizontal_push', 'compound', 'intermediate', 'reviewed')
    \`).run();
    if (${approveAnimation}) {
      database.prepare(\`
        INSERT INTO exercise_media (
          exercise_id, remote_url, media_type, source, source_url, license, license_url, attribution, sha256, enabled
        ) VALUES ('bench', 'https://upload.wikimedia.org/example/bench.gif', 'image/gif', 'Wikimedia Commons',
          'https://commons.wikimedia.org/wiki/File:Bench.gif', 'CC BY-SA 4.0',
          'https://creativecommons.org/licenses/by-sa/4.0/', 'Example Author', ?, 1)
      \`).run(${JSON.stringify(GIF_SHA256)});
    }

    const { handleMessage } = await import(${JSON.stringify(BOT_MODULE)});
    await handleMessage({
      chat: { id: 1, type: "private" },
      from: { id: 123, first_name: "Test" },
      text: ${JSON.stringify(userMessage)}
    });

    const errors = getDb().prepare("SELECT scope, message FROM error_logs").all();
    console.log(JSON.stringify({ sent, animationRequests, toolOutputs, errors }));
  `;

  try {
    const output = execFileSync(process.execPath, ["--input-type=module", "-e", script], {
      // Gecici klasorde calisir: yerel .env ve allowlist dosyalari teste karismaz.
      cwd: directory,
      encoding: "utf8",
      env: {
        ...withoutModelEnv(process.env),
        DB_PATH: dbPath,
        TELEGRAM_BOT_TOKEN: "123:test-token",
        TELEGRAM_ALLOWED_USER_IDS: "123",
        TELEGRAM_ADMIN_USER_IDS: "999",
        TELEGRAM_ALLOW_ALL: "false",
        ...(modelAvailable ? {
          LLM_BASE_URL: "https://llm.test/v1",
          LLM_API_KEY: "test-key",
          LLM_MODEL: "test-model",
          LLM_API_STYLE: "responses",
          OPENAI_API_KEY: "test-key"
        } : {})
      }
    });
    return JSON.parse(output.trim().split(/\r?\n/).at(-1));
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

function withoutModelEnv(env) {
  const { LLM_BASE_URL, LLM_API_KEY, OPENAI_API_KEY, ...rest } = env;
  return rest;
}

test("a form question is answered in the model's voice with the approved animation alongside", () => {
  const result = askAboutForm();

  assert.equal(result.sent[0], MODEL_REPLY);
  assert.equal(result.animationRequests.length, 1);
  assert.equal(result.sent[1], CREDIT_TEXT);
  assert.equal(result.sent.length, 2);
});

test("licence and attribution reach the user from the tool result, not from the model", () => {
  const result = askAboutForm();

  assert.doesNotMatch(result.toolOutputs.join("\n"), /CC BY-SA|Example Author|creativecommons/i);
  assert.equal(result.sent.at(-1), CREDIT_TEXT);
});

test("an exercise without an approved animation is answered in the same voice", () => {
  const result = askAboutForm({ approveAnimation: false });

  assert.deepEqual(result.sent, [MODEL_REPLY]);
  assert.deepEqual(result.animationRequests, []);
});

test("a failed animation upload leaves a meaningful answer and a source link", () => {
  const result = askAboutForm({ animationUploadFails: true });

  assert.equal(result.sent[0], MODEL_REPLY);
  assert.match(result.sent[1], /https:\/\/commons\.wikimedia\.org\/wiki\/File:Bench\.gif/);
  assert.equal(result.errors.length, 1);
  assert.equal(result.errors[0].scope, "exercise_animation_send");
});

const DATASET_ANSWER = "Barbell Bench Press\nHedef: pectorals | Ekipman: barbell\n\nKurek kemiklerini geriye al ve bari kontrollu indir.";

test("without a configured model a form question still gets the dataset instructions and animation", () => {
  const result = askAboutForm({ modelAvailable: false });

  assert.deepEqual(result.sent, [DATASET_ANSWER, CREDIT_TEXT]);
  assert.equal(result.animationRequests.length, 1);
  assert.deepEqual(result.errors, []);
});

test("a failing model does not leave a form question unanswered", () => {
  const result = askAboutForm({ modelFails: true });

  assert.deepEqual(result.sent, [DATASET_ANSWER, CREDIT_TEXT]);
  assert.equal(result.animationRequests.length, 1);
});

test("without a model an exercise lacking approved media falls back to the unavailable notice", () => {
  const result = askAboutForm({ modelAvailable: false, approveAnimation: false });

  assert.equal(result.sent.length, 1);
  assert.match(result.sent[0], /sohbet modeline ulasamiyorum/i);
  assert.deepEqual(result.animationRequests, []);
});
