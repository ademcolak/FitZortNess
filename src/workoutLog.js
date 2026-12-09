import { getDb } from "./db.js";

const MAX_DAYS_AGO = 30;
const SUMMARY_WORKOUT_DAYS = 5;

export function todayIso(now = new Date()) {
  return now.toISOString().slice(0, 10);
}

// entries: [{ exercise_name, sets, reps, weight_kg? }]. Gecersiz tek bir satir varsa hicbiri yazilmaz.
export function logWorkout(userId, { entries = [], daysAgo = 0 } = {}, { database = getDb(), today = todayIso() } = {}) {
  const offset = Number(daysAgo ?? 0);
  if (!Number.isInteger(offset) || offset < 0 || offset > MAX_DAYS_AGO) {
    return { ok: false, error: `Tarih bugun ile ${MAX_DAYS_AGO} gun oncesi arasinda olmali.` };
  }
  const cleaned = [];
  for (const entry of entries || []) {
    const name = String(entry?.exercise_name || "").replace(/\s+/g, " ").trim().slice(0, 80);
    const sets = Number(entry?.sets);
    const reps = Number(entry?.reps);
    const weight = entry?.weight_kg === null || entry?.weight_kg === undefined ? null : Number(entry.weight_kg);
    if (name.length < 2) return { ok: false, error: "Hareket adi eksik." };
    if (!Number.isInteger(sets) || sets < 1 || sets > 20) return { ok: false, error: `${name}: set sayisi 1-20 arasinda olmali.` };
    if (!Number.isInteger(reps) || reps < 1 || reps > 200) return { ok: false, error: `${name}: tekrar sayisi 1-200 arasinda olmali.` };
    if (weight !== null && (!Number.isFinite(weight) || weight < 0 || weight > 1000)) return { ok: false, error: `${name}: agirlik 0-1000 kg arasinda olmali.` };
    cleaned.push({ exercise_name: name, sets, reps, weight_kg: weight });
  }
  if (!cleaned.length) return { ok: false, error: "Kaydedilecek hareket yok." };

  const performedOn = shiftDate(today, -offset);
  const insert = database.prepare("INSERT INTO workout_logs (user_id, performed_on, exercise_name, sets, reps, weight_kg) VALUES (?, ?, ?, ?, ?, ?)");
  database.exec("BEGIN IMMEDIATE");
  try {
    for (const entry of cleaned) insert.run(userId, performedOn, entry.exercise_name, entry.sets, entry.reps, entry.weight_kg);
    database.exec("COMMIT");
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
  return { ok: true, date: performedOn, entries: cleaned };
}

export function getRecentWorkoutLogs(userId, { workoutDays = SUMMARY_WORKOUT_DAYS, database = getDb() } = {}) {
  return database.prepare(`
    SELECT performed_on, exercise_name, sets, reps, weight_kg
    FROM workout_logs
    WHERE user_id = ? AND performed_on IN (
      SELECT DISTINCT performed_on FROM workout_logs WHERE user_id = ? ORDER BY performed_on DESC LIMIT ?
    )
    ORDER BY performed_on DESC, id ASC
  `).all(userId, userId, workoutDays);
}

export function getWeeklyWorkoutTotals(userId, { database = getDb(), today = todayIso() } = {}) {
  const row = database.prepare(`
    SELECT COUNT(DISTINCT performed_on) AS days, COALESCE(SUM(sets), 0) AS sets
    FROM workout_logs
    WHERE user_id = ? AND performed_on > ? AND performed_on <= ?
  `).get(userId, shiftDate(today, -7), today);
  return { days: row.days, sets: row.sets };
}

export function formatWorkoutEntry(entry) {
  const weight = entry.weight_kg === null || entry.weight_kg === undefined ? "" : `, ${Number(entry.weight_kg)} kg`;
  return `${entry.exercise_name}: ${entry.sets} set x ${entry.reps} tekrar${weight}`;
}

export function formatWorkoutLogSummary(rows, weekly) {
  const lines = [`Antrenman gunlugun (son ${SUMMARY_WORKOUT_DAYS} antrenman gunu):`];
  let currentDay = null;
  for (const row of rows) {
    if (row.performed_on !== currentDay) {
      currentDay = row.performed_on;
      lines.push("", currentDay);
    }
    lines.push(`- ${formatWorkoutEntry(row)}`);
  }
  lines.push("", `Son 7 gun: ${weekly.days} antrenman gunu, ${weekly.sets} set.`);
  return lines.join("\n");
}

function shiftDate(isoDate, days) {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
