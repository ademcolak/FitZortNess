import { config } from "./config.js";
import { conversationTracker } from "./conversationTracker.js";
import { getDb } from "./db.js";
import { isDestructiveAdminActionConfirmed } from "./inputValidation.js";
import { deleteUserData, findUserByTelegramId } from "./userData.js";
import { todayIso } from "./workoutLog.js";

export const ADMIN_COMMANDS = new Set([
  "/admin_users",
  "/admin_usage",
  "/admin_logs",
  "/admin_errors",
  "/admin_evaluate",
  "/admin_insights",
  "/admin_feedback",
  "/admin_reset_limit",
  "/admin_clear_user",
  "/admin_delete_user",
  "/admin_clear_all"
]);

export async function handleAdminCommand({ chatId, telegramUserId, text, send, sessionEvaluator }) {
  if (!isAdmin(telegramUserId)) {
    await send(chatId, "Admin yetkin yok.");
    return;
  }

  const parts = text.split(/\s+/);
  const command = parts[0];
  const arg = parts[1];
  const confirmation = parts[2];

  if (command === "/admin_users") {
    const rows = getDb().prepare(`
      SELECT u.id, u.telegram_user_id, u.display_name, p.goal, p.days_per_week, p.updated_at
      FROM users u
      LEFT JOIN user_profiles p ON p.user_id = u.id
      ORDER BY u.id
    `).all();
    await send(chatId, rows.map((row) => `${row.id} | tg:${row.telegram_user_id} | ${row.display_name || "-"} | ${row.goal || "profil yok"} | ${row.days_per_week || "-"} gun`).join("\n") || "Kullanici yok.");
    return;
  }
  if (command === "/admin_usage") {
    const day = todayIso();
    const rows = getDb().prepare(`
      SELECT u.telegram_user_id, u.display_name, d.count
      FROM usage_daily d
      JOIN users u ON u.id = d.user_id
      WHERE d.day = ?
      ORDER BY d.count DESC
    `).all(day);
    await send(chatId, rows.map((row) => `${row.telegram_user_id} | ${row.display_name || "-"} | ${row.count}`).join("\n") || "Bugun kullanim yok.");
    return;
  }
  if (command === "/admin_logs") {
    const rows = getDb().prepare(`
      SELECT l.created_at, u.telegram_user_id, l.event_type, l.model_action, l.model, l.input_tokens, l.output_tokens
      FROM interaction_logs l
      LEFT JOIN users u ON u.id = l.user_id
      ORDER BY l.id DESC
      LIMIT 30
    `).all();
    await send(chatId, rows.map((row) => `${row.created_at} | ${row.telegram_user_id || "-"} | ${row.event_type} | ${row.model_action || "-"} | ${row.model || "-"} | in:${row.input_tokens ?? "-"} out:${row.output_tokens ?? "-"}`).join("\n") || "Log yok.");
    return;
  }
  if (command === "/admin_errors") {
    const rows = getDb().prepare(`
      SELECT e.created_at, u.telegram_user_id, e.scope, e.message
      FROM error_logs e
      LEFT JOIN users u ON u.id = e.user_id
      ORDER BY e.id DESC
      LIMIT 30
    `).all();
    await send(chatId, rows.map((row) => `${row.created_at} | ${row.telegram_user_id || "-"} | ${row.scope}\n${row.message}`).join("\n\n") || "Error yok.");
    return;
  }
  if (command === "/admin_insights") {
    const rows = getDb().prepare("SELECT key, count, updated_at FROM feedback_insights ORDER BY count DESC").all();
    const insights = sessionEvaluator.getInsights();
    const feedbackText = rows.map((row) => `${row.key}: ${row.count} (${row.updated_at})`).join("\n") || "Kayit yok.";
    await send(chatId, [
      `Degerlendirilen oturum: ${insights.evaluatedSessions}`,
      `Toplam tur: ${insights.totalTurns} | Oturum basina ortalama: ${insights.averageTurns}`,
      `Memnuniyet: positive ${insights.satisfaction.positive || 0} | neutral ${insights.satisfaction.neutral || 0} | negative ${insights.satisfaction.negative || 0}`,
      `Konular: ${formatCounts(insights.topics)}`,
      `Feature kullanimi: ${formatCounts(insights.features)}`,
      `Surunme noktalari: ${formatCounts(insights.friction)}`,
      "",
      "Manuel feedback:",
      feedbackText
    ].join("\n"));
    return;
  }
  if (command === "/admin_evaluate") {
    conversationTracker.finalizeStaleSessions();
    const limit = Math.max(1, Math.min(100, Number.parseInt(arg, 10) || 20));
    const result = await sessionEvaluator.evaluatePending({ limit });
    const labels = result.results.reduce((counts, item) => {
      counts[item.satisfaction_label] = (counts[item.satisfaction_label] || 0) + 1;
      return counts;
    }, {});
    await send(chatId, result.evaluated
      ? `${result.evaluated} oturum degerlendirildi. positive ${labels.positive || 0} | neutral ${labels.neutral || 0} | negative ${labels.negative || 0}`
      : "Degerlendirilmeyi bekleyen tamamlanmis oturum yok.");
    return;
  }
  if (command === "/admin_feedback") {
    const rows = getDb().prepare(`
      SELECT f.created_at, u.telegram_user_id, f.context, f.rating, f.comment
      FROM feedback f
      JOIN users u ON u.id = f.user_id
      ORDER BY f.id DESC
      LIMIT 20
    `).all();
    await send(chatId, rows.map((row) => `${row.created_at} | ${row.telegram_user_id} | ${row.context} | ${row.rating}\n${row.comment}`).join("\n\n") || "Feedback yok.");
    return;
  }
  if (command === "/admin_clear_all") {
    if (!isDestructiveAdminActionConfirmed(arg)) {
      await send(chatId, "Bu islem tum kullanici verilerini kalici olarak siler. Onaylamak icin /admin_clear_all CONFIRM yaz.");
      return;
    }
    const db = getDb();
    db.exec("BEGIN IMMEDIATE");
    try {
      db.exec("DELETE FROM feedback_insights; DELETE FROM feedback; DELETE FROM interaction_logs; DELETE FROM error_logs; DELETE FROM usage_daily; DELETE FROM messages; DELETE FROM workout_programs; DELETE FROM workout_logs; DELETE FROM user_state; DELETE FROM user_memory; DELETE FROM user_profiles; DELETE FROM users;");
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
    await send(chatId, "Tum kullanici verileri silindi.");
    return;
  }
  if (command === "/admin_clear_user" && arg) {
    if (!isDestructiveAdminActionConfirmed(confirmation)) {
      await send(chatId, `Bu islem ${arg} kullanicisinin tum verilerini temizler. Onaylamak icin /admin_clear_user ${arg} CONFIRM yaz.`);
      return;
    }
    const user = findUserByTelegramId(arg);
    if (!user) return send(chatId, "Kullanici bulunamadi.");
    deleteUserData(user.id);
    await send(chatId, `${arg} icin profil, mesaj, program, state ve feedback silindi. Kullanici kaydi duruyor.`);
    return;
  }
  if (command === "/admin_delete_user" && arg) {
    if (!isDestructiveAdminActionConfirmed(confirmation)) {
      await send(chatId, `Bu islem ${arg} kullanicisini kalici olarak siler. Onaylamak icin /admin_delete_user ${arg} CONFIRM yaz.`);
      return;
    }
    const user = findUserByTelegramId(arg);
    if (!user) return send(chatId, "Kullanici bulunamadi.");
    deleteUserData(user.id, { deleteUser: true });
    await send(chatId, `${arg} tamamen silindi.`);
    return;
  }
  if (command === "/admin_reset_limit" && arg) {
    const user = findUserByTelegramId(arg);
    if (!user) return send(chatId, "Kullanici bulunamadi.");
    getDb().prepare("DELETE FROM usage_daily WHERE user_id = ?").run(user.id);
    await send(chatId, `${arg} limit kaydi sifirlandi.`);
    return;
  }

  await send(chatId, adminHelpText());
}

export function adminHelpText() {
  return [
    "Admin komutlari:",
    "/admin_users",
    "/admin_usage",
    "/admin_logs",
    "/admin_errors",
    "/admin_evaluate [LIMIT]",
    "/admin_insights",
    "/admin_feedback",
    "/admin_reset_limit TELEGRAM_ID",
    "/admin_clear_user TELEGRAM_ID CONFIRM",
    "/admin_delete_user TELEGRAM_ID CONFIRM",
    "/admin_clear_all CONFIRM"
  ].join("\n");
}

function formatCounts(counts) {
  const entries = Object.entries(counts || {}).sort((a, b) => b[1] - a[1]);
  return entries.length ? entries.map(([key, count]) => `${key} ${count}`).join(" | ") : "kayit yok";
}

export function isAdmin(telegramUserId) {
  return config.adminUserIds.includes(String(telegramUserId));
}
