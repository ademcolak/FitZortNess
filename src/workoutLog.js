import { getDb } from "./db.js";
import { canonicalExerciseName } from "./exerciseSearch.js";

const MAX_DAYS_AGO = 30;
const MAX_ENTRIES = 20;
// Kullanici basina son 24 saatte yazilabilecek satir. /kaydet mesaj limitine sayilmadigi icin tavan burada.
const MAX_ROWS_PER_DAY = 100;
const SUMMARY_WORKOUT_DAYS = 5;
const SUGGESTION_WINDOW_DAYS = 28;

// Gunluk ve gunluk limit sayaci Turkiye takvim gunuyle tutulur. Eski (UTC gunuyle yazilmis) satirlar oldugu gibi kalir.
const localDateFormat = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Istanbul", year: "numeric", month: "2-digit", day: "2-digit" });

// Bir anin Turkiye saatine gore takvim gunu (YYYY-MM-DD).
export function localDateIso(date) {
  return localDateFormat.format(date);
}

export function todayIso(now = new Date()) {
  return localDateIso(now);
}

// "bench press 3x8 60; plank 3x30 dun" -> logWorkout girdisi. Anlasilmayan metin icin null.
// Yalnizca ayristirir; aralik kontrolleri logWorkout'tadir, log_workout araciyla ayni kurallar gecerli olur.
export function parseWorkoutText(text) {
  let rest = String(text || "").trim();
  let daysAgo = 0;
  const day = rest.match(/(?:^|\s)(bug[uü]n|d[uü]n|(\d+)\s*g[uü]n\s*[oö]nce)$/i);
  if (day) {
    daysAgo = day[2] ? Number(day[2]) : /^d/i.test(day[1]) ? 1 : 0;
    rest = rest.slice(0, day.index).trim();
  }
  const entries = [];
  for (const part of rest.split(";").map((item) => item.trim()).filter(Boolean)) {
    const match = part.match(/^(.+?)\s+(\d+)\s*[x×*]\s*(\d+)(?:\s+(\d+(?:[.,]\d+)?)\s*(?:kg)?)?$/i);
    // "bench 60 3x8": agirlik basa yazilmis; adin parcasi sanip agirliksiz kaydetmek yerine reddet.
    if (!match || /(\d|kg)$/i.test(match[1])) return null;
    entries.push({
      exercise_name: match[1],
      sets: Number(match[2]),
      reps: Number(match[3]),
      weight_kg: match[4] === undefined ? null : Number(match[4].replace(",", "."))
    });
  }
  return entries.length ? { entries, daysAgo } : null;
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
  if (cleaned.length > MAX_ENTRIES) return { ok: false, error: `Tek seferde en fazla ${MAX_ENTRIES} hareket kaydedilebilir.` };

  // created_at (UTC) uzerinden kayan 24 saat: days_ago ile baska gunlere yazmak tavani asmaz.
  const recent = database.prepare("SELECT COUNT(*) AS count FROM workout_logs WHERE user_id = ? AND created_at > datetime('now', '-1 day')").get(userId).count;
  if (recent + cleaned.length > MAX_ROWS_PER_DAY) {
    return { ok: false, error: `Gunluk kayit siniri: son 24 saatte en fazla ${MAX_ROWS_PER_DAY} satir kaydedilebilir (su an ${recent}).` };
  }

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

// Kullanicinin en son yazilan tek satirini siler ve geri verir; kayit yoksa null.
export function deleteLastWorkoutLog(userId, { database = getDb() } = {}) {
  return database.prepare(`
    DELETE FROM workout_logs
    WHERE id = (SELECT MAX(id) FROM workout_logs WHERE user_id = ?)
    RETURNING performed_on, exercise_name, sets, reps, weight_kg
  `).get(userId) ?? null;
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

// today ile biten 7 gunluk pencere; onceki hafta icin today'i 7 gun geri ver.
export function getWeeklyWorkoutTotals(userId, { database = getDb(), today = todayIso() } = {}) {
  const row = database.prepare(`
    SELECT COUNT(DISTINCT performed_on) AS days, COALESCE(SUM(sets), 0) AS sets
    FROM workout_logs
    WHERE user_id = ? AND performed_on > ? AND performed_on <= ?
  `).get(userId, shiftDate(today, -7), today);
  return { days: row.days, sets: row.sets };
}

export function getPreviousWeekWorkoutTotals(userId, { database = getDb(), today = todayIso() } = {}) {
  return getWeeklyWorkoutTotals(userId, { database, today: shiftDate(today, -7) });
}

// Son 7 gunde yapilan agirlikli hareketlerde, hareketin son iki antrenman gununun en agir setini karsilastirir.
// Vucut agirligi hareketleri ve tek kaydi olan hareketler icin oneri uretmez. Es anlamli adlar ("bench", "bench press")
// yalnizca burada, okurken birlestirilir; kayitli adlar degismez.
export function getLoadSuggestions(userId, { database = getDb(), today = todayIso() } = {}) {
  const rows = database.prepare(`
    SELECT performed_on, exercise_name, sets, reps, weight_kg
    FROM workout_logs
    WHERE user_id = ? AND weight_kg > 0 AND performed_on > ? AND performed_on <= ?
    ORDER BY performed_on DESC, weight_kg DESC, reps DESC, sets DESC
  `).all(userId, shiftDate(today, -SUGGESTION_WINDOW_DAYS), today);

  const sessionsByExercise = new Map();
  for (const row of rows) {
    const key = canonicalExerciseName(row.exercise_name);
    const sessions = sessionsByExercise.get(key) || [];
    // Siralama geregi bir gunun ilk satiri o gunun en agir setidir.
    if (sessions.at(-1)?.performed_on !== row.performed_on) sessions.push(row);
    sessionsByExercise.set(key, sessions);
  }

  const weekStart = shiftDate(today, -7);
  const suggestions = [];
  for (const [latest, previous] of sessionsByExercise.values()) {
    if (previous && latest.performed_on > weekStart) suggestions.push(`${latest.exercise_name}: ${suggestLoad(latest, previous)}`);
  }
  return suggestions;
}

function suggestLoad(latest, previous) {
  const weight = latest.weight_kg;
  if (weight > previous.weight_kg) return `yuk ${previous.weight_kg} kg'dan ${weight} kg'a cikti; tekrarlar oturana kadar ${weight} kg'da kal.`;
  if (weight < previous.weight_kg) return `${weight} kg ile devam et; tekrarlar oturunca yeniden artir.`;
  if (latest.reps < previous.reps || latest.sets < previous.sets) {
    return `${weight} kg'da kal; once ${previous.sets} set x ${previous.reps} tekrari yeniden tamamla.`;
  }
  // shortcut: sabit adim (20 kg altinda 1 kg, ustunde 2.5 kg); programdaki tekrar hedefi baglaninca ona gore hesapla.
  const next = weight + (weight < 20 ? 1 : 2.5);
  return `${weight} kg'da ${latest.sets} set x ${latest.reps} tekrar iki antrenmandir tamam; siradakinde ${next} kg dene.`;
}

export function formatWorkoutEntry(entry) {
  const weight = entry.weight_kg === null || entry.weight_kg === undefined ? "" : `, ${Number(entry.weight_kg)} kg`;
  return `${entry.exercise_name}: ${entry.sets} set x ${entry.reps} tekrar${weight}`;
}

export function formatWorkoutLogSummary(rows, weekly, { previousWeek = null, targetDays = null, suggestions = null } = {}) {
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
  if (previousWeek) lines.push(`Onceki 7 gun: ${previousWeek.days} antrenman gunu, ${previousWeek.sets} set.`);
  if (targetDays) lines.push(`Program hedefi haftada ${targetDays} gun: son 7 gunde ${weekly.days}/${targetDays}.`);
  if (suggestions?.length) {
    lines.push("", "Yuk onerisi (son iki kaydina gore):", ...suggestions.map((item) => `- ${item}`), "Agri ya da form bozulmasi varsa yuku artirma.");
  } else if (suggestions) {
    lines.push("", "Yuk onerisi icin ayni agirlikli hareketin iki ayri gunde kaydi gerekiyor.");
  }
  return lines.join("\n");
}

function shiftDate(isoDate, days) {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
