import { getDb } from "./db.js";

// Bir kullaniciya ait satirlarin tutuldugu tablolar. conversation_turns ve session_evaluations,
// conversation_sessions silinince ON DELETE CASCADE ile temizlenir.
const USER_OWNED_TABLES = [
  "feedback",
  "interaction_logs",
  "error_logs",
  "usage_daily",
  "messages",
  "conversation_sessions",
  "workout_programs",
  "workout_logs",
  "agent_drafts",
  "user_state",
  "user_memory",
  "user_profiles"
];

export function findUserByTelegramId(telegramUserId, database = getDb()) {
  return database.prepare("SELECT * FROM users WHERE telegram_user_id = ?").get(String(telegramUserId));
}

// Admin silme komutlari ve kullanicinin kendi /verimi_sil komutu ayni yolu kullanir.
// keepUsage: gunluk mesaj sayaci korunur (silme, limiti sifirlamanin yolu olmasin).
// clearDisplayName: kullanici kaydi kalirken gorunen ad da silinir.
export function deleteUserData(userId, { deleteUser = false, keepUsage = false, clearDisplayName = false, database = getDb() } = {}) {
  database.exec("BEGIN IMMEDIATE");
  try {
    for (const table of USER_OWNED_TABLES) {
      if (keepUsage && table === "usage_daily") continue;
      database.prepare(`DELETE FROM ${table} WHERE user_id = ?`).run(userId);
    }
    if (deleteUser) database.prepare("DELETE FROM users WHERE id = ?").run(userId);
    else if (clearDisplayName) database.prepare("UPDATE users SET display_name = NULL WHERE id = ?").run(userId);
    database.exec("COMMIT");
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
}
