import { updateProfileField } from "./coachTools.js";
import { getActiveProgram, getDb, getProfile } from "./db.js";
import { normalizeTurkishText } from "./exerciseSearch.js";
import { formatProgram } from "./formatters.js";
import { deleteUserData } from "./userData.js";
import { deleteLastWorkoutLog, formatWorkoutEntry, formatWorkoutLogSummary, getLoadSuggestions, getPreviousWeekWorkoutTotals, getRecentWorkoutLogs, getWeeklyWorkoutTotals, localDateIso, logWorkout, parseWorkoutText, todayIso } from "./workoutLog.js";

export const USER_COMMANDS = [
  { command: "program", description: "Aktif antrenman programini goster" },
  { command: "profil", description: "Profili goster ya da duzelt: /profil gun 4" },
  { command: "kaydet", description: "Antrenman kaydi ekle: /kaydet bench press 3x8 60" },
  { command: "gunluk", description: "Antrenman kayitlari, haftalik ozet ve yuk onerisi" },
  { command: "geri_al", description: "Son antrenman kaydini (tek satir) sil" },
  { command: "verimi_sil", description: "Kayitli verilerimi sil" },
  { command: "help", description: "Komutlari goster" }
];

const SELF_DELETE_CONFIRMATION = "onayla";
const GOAL_LABELS = { muscle_gain: "kas kazanimi", fat_loss: "yag yakimi", strength: "kuvvet", general_fitness: "genel fitness" };
const LEVEL_LABELS = { beginner: "baslangic", intermediate: "orta", advanced: "ileri" };
const PROFILE_EDITS = {
  hedef: { field: "goal", values: { kas: "muscle_gain", yag: "fat_loss", kuvvet: "strength", genel: "general_fitness" } },
  seviye: { field: "level", values: { baslangic: "beginner", orta: "intermediate", ileri: "advanced" } },
  gun: { field: "days_per_week" }
};
const PROFILE_EDIT_USAGE = [
  "Duzeltmek icin:",
  "/profil hedef kas | yag | kuvvet | genel",
  "/profil seviye baslangic | orta | ileri",
  "/profil gun 3 | 4 | 5",
  "Ekipman, kisit ve diger bilgiler icin yeni program isterken degisen bilgiyi yazman yeterli."
].join("\n");
const LOG_USAGE = [
  "Kullanim: /kaydet hareket setxtekrar [kg] [dun | N gun once]",
  "Ornek: /kaydet bench press 3x8 60",
  "Vucut agirligi icin kg yazma: /kaydet barfiks 3x10 dun",
  "Birden fazla hareket icin araya ; koy: /kaydet squat 5x5 80; plank 3x30"
].join("\n");
const CREATE_PROGRAM_HINT = "Olusturmak icin normal bir cumleyle yazman yeterli, ornegin \"kas kazanimi icin 4 gunluk program hazirla\".";

// "/program@BotAdi arg" -> { name: "/program", args: ["arg"] }
export function parseCommand(text) {
  const [rawName = "", ...args] = String(text || "").trim().split(/\s+/);
  return { name: rawName.replace(/@\w+$/, "").toLowerCase(), args };
}

export function isUserCommand(name) {
  return USER_COMMANDS.some((item) => `/${item.command}` === name);
}

export function userHelpText() {
  return [
    "Komutlar:",
    ...USER_COMMANDS.map((item) => `/${item.command} - ${item.description}`),
    "",
    "Bunun disinda ne istersen dogal bir cumleyle yazabilirsin."
  ].join("\n");
}

// userId null ise kullanici henuz kayitli degildir; komutlar kayit olusturmadan cevap verir.
export function runUserCommand({ name, args = [], userId = null, database = getDb(), today = todayIso() }) {
  if (name === "/help") return userHelpText();
  if (name === "/program") return programText(userId, database);
  if (name === "/profil") return profileText(userId, database, args);
  if (name === "/kaydet") return saveWorkoutText(userId, args, database, today);
  if (name === "/gunluk") return workoutLogText(userId, database, today);
  if (name === "/geri_al") return undoLastWorkoutText(userId, database);
  if (name === "/verimi_sil") return deleteOwnData(userId, args, database);
  return null;
}

function programText(userId, database) {
  const active = userId === null ? null : getActiveProgram(userId, database);
  if (!active) return `Kayitli aktif programin yok. ${CREATE_PROGRAM_HINT}`;
  return [
    `Aktif programin (${dateLabel(active.created_at)} tarihinde olusturuldu):`,
    "",
    formatProgram(active.program, null)
  ].join("\n");
}

function profileText(userId, database, args = []) {
  let profile = userId === null ? null : getProfile(userId, database);
  if (!profile) {
    return `Kayitli profilin yok. Program hazirlarken hedef, seviye, haftalik gun, ekipman ve kisit bilgilerini sorup kaydederim. ${CREATE_PROGRAM_HINT}`;
  }

  let heading = "Kayitli profilin:";
  if (args.length) {
    const edit = PROFILE_EDITS[normalizeTurkishText(args[0])];
    const text = args.slice(1).join(" ");
    const value = edit?.values ? edit.values[normalizeTurkishText(text)] : text;
    if (!edit || !value) return PROFILE_EDIT_USAGE;
    const result = updateProfileField(userId, edit.field, value, database);
    if (!result.ok) return `Degismedi. ${result.error}\n\n${PROFILE_EDIT_USAGE}`;
    profile = getProfile(userId, database);
    heading = "Profil guncellendi. Aktif programin degismedi; yeni bilgiyle program istersen normal bir cumleyle yeni program iste.\n\nKayitli profilin:";
  }

  const lines = [
    heading,
    `- Hedef: ${GOAL_LABELS[profile.goal] || profile.goal || "belirtilmemis"}`,
    `- Seviye: ${LEVEL_LABELS[profile.level] || profile.level || "belirtilmemis"}`,
    `- Haftalik antrenman gunu: ${profile.days_per_week || "belirtilmemis"}`,
    `- Ekipman: ${listLabel(profile.equipment, "belirtilmemis")}`,
    `- Kisit/sakatlik: ${listLabel(profile.injuries, "yok")}`
  ];
  if (profile.priority_muscles?.length) lines.push(`- Oncelikli bolgeler: ${listLabel(profile.priority_muscles)}`);
  if (profile.deemphasized_muscles?.length) lines.push(`- Geri planda tutulan bolgeler: ${listLabel(profile.deemphasized_muscles)}`);
  if (profile.excluded_exercises?.length) lines.push(`- Istenmeyen hareketler: ${listLabel(profile.excluded_exercises)}`);
  if (profile.preferred_split) lines.push(`- Tercih edilen split: ${profile.preferred_split}`);
  if (profile.session_duration_min) lines.push(`- Seans suresi: ${profile.session_duration_min} dk`);
  if (profile.age) lines.push(`- Yas: ${profile.age}`);
  if (profile.height_cm) lines.push(`- Boy: ${profile.height_cm} cm`);
  if (profile.weight_kg) lines.push(`- Kilo: ${profile.weight_kg} kg`);
  lines.push(
    "",
    `Son guncelleme: ${dateLabel(profile.updated_at)}`,
    PROFILE_EDIT_USAGE,
    "Tum verini silmek icin /verimi_sil."
  );
  return lines.join("\n");
}

function workoutLogText(userId, database, today) {
  const rows = userId === null ? [] : getRecentWorkoutLogs(userId, { database });
  if (!rows.length) {
    return "Henuz antrenman kaydin yok. Kaydetmek icin /kaydet bench press 3x8 60 yazabilir ya da yaptigini normal bir cumleyle anlatabilirsin, ornegin \"bugun bench press 3x8 60 kg yaptim\".";
  }
  return formatWorkoutLogSummary(rows, getWeeklyWorkoutTotals(userId, { database, today }), {
    previousWeek: getPreviousWeekWorkoutTotals(userId, { database, today }),
    targetDays: getActiveProgram(userId, database)?.program?.days_per_week ?? getProfile(userId, database)?.days_per_week ?? null,
    suggestions: getLoadSuggestions(userId, { database, today })
  });
}

// userId null ise (bot bu komutta kullaniciyi olusturur; dogrudan cagrilarda olabilir) yazmadan kullanimi gosterir.
function saveWorkoutText(userId, args, database, today) {
  const parsed = parseWorkoutText(args.join(" "));
  if (!parsed || userId === null) return LOG_USAGE;
  const result = logWorkout(userId, parsed, { database, today });
  if (!result.ok) return `Kaydedilmedi. ${result.error}\n\n${LOG_USAGE}`;
  return [`Kaydedildi (${result.date}):`, ...result.entries.map((entry) => `- ${formatWorkoutEntry(entry)}`), "", "Kayitlarin ve yuk onerisi icin /gunluk. Yanlis girdiysen /geri_al son satiri siler."].join("\n");
}

function undoLastWorkoutText(userId, database) {
  const removed = userId === null ? null : deleteLastWorkoutLog(userId, { database });
  if (!removed) return "Silinecek antrenman kaydin yok.";
  return [`Silindi (${removed.performed_on}):`, `- ${formatWorkoutEntry(removed)}`, "", "Bir onceki satiri da silmek icin yeniden /geri_al yaz."].join("\n");
}

function deleteOwnData(userId, args, database) {
  if (String(args[0] || "").toLowerCase() !== SELF_DELETE_CONFIRMATION) {
    return [
      "Bu islem profilini, programlarini, antrenman gunlugunu, yarim kalan taslaklarini, konusma gecmisini ve geri bildirimlerini kalici olarak siler; geri alinamaz.",
      "Yalnizca Telegram kullanici ID'n ve bugunku mesaj sayacin (gunluk limit icin) kalir.",
      `Onayliyorsan /verimi_sil ${SELF_DELETE_CONFIRMATION} yaz.`
    ].join("\n");
  }
  if (userId === null) return "Sana ait kayitli veri yok.";
  deleteUserData(userId, { keepUsage: true, clearDisplayName: true, database });
  return "Verilerin silindi. Yeniden baslamak istersen yazman yeterli.";
}

function listLabel(values, emptyLabel = "") {
  const items = (values || []).map((value) => String(value).trim()).filter(Boolean);
  return items.length ? items.join(", ") : emptyLabel;
}

// SQLite CURRENT_TIMESTAMP ("YYYY-MM-DD HH:MM:SS", UTC) degerini Turkiye takvim gunu olarak gosterir.
function dateLabel(timestamp) {
  const text = String(timestamp || "");
  const date = new Date(`${text.replace(" ", "T")}Z`);
  return Number.isNaN(date.getTime()) ? text.slice(0, 10) || "bilinmiyor" : localDateIso(date);
}
