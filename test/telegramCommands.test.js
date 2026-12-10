import assert from "node:assert/strict";
import test from "node:test";
import { getTelegramCommandSetupOperations } from "../src/telegramCommands.js";

const USER_MENU = [
  { command: "program", description: "Aktif antrenman programini goster" },
  { command: "profil", description: "Profili goster ya da duzelt: /profil gun 4" },
  { command: "kaydet", description: "Antrenman kaydi ekle: /kaydet bench press 3x8 60" },
  { command: "gunluk", description: "Antrenman kayitlari, haftalik ozet ve yuk onerisi" },
  { command: "geri_al", description: "Son antrenman kaydini (tek satir) sil" },
  { command: "verimi_sil", description: "Kayitli verilerimi sil" },
  { command: "help", description: "Komutlari goster" }
];
const ADMIN_MENU = [...USER_MENU.slice(0, -1), { command: "help", description: "Kullanici ve admin komutlarini goster" }];

test("Telegram command menu lists the user commands for everyone and the combined help for admins", () => {
  assert.deepEqual(getTelegramCommandSetupOperations(["123", "456"]), [
    { method: "setMyCommands", body: { commands: USER_MENU, scope: { type: "default" } } },
    { method: "setMyCommands", body: { commands: ADMIN_MENU, scope: { type: "chat", chat_id: 123 } } },
    { method: "setMyCommands", body: { commands: ADMIN_MENU, scope: { type: "chat", chat_id: 456 } } }
  ]);
});

test("no admin command is ever published in a Telegram menu", () => {
  assert.doesNotMatch(JSON.stringify(getTelegramCommandSetupOperations(["123"])), /admin_/);
});
