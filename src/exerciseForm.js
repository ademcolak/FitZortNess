import { getDb } from "./db.js";
import { findApprovedExerciseAnimation } from "./exerciseMedia.js";
import { findExerciseByName } from "./exerciseSearch.js";

const FORM_QUERY_WORDS = new Set([
  "bana", "dogru", "form", "formu", "goster", "gosterir", "hali", "halini", "hareket", "hareketi", "hareketin", "hareketini",
  "mi", "misin", "nasil", "olmali", "pozisyon", "pozisyonu", "teknik", "teknigi", "yapilir", "yapiliyor", "yapilis", "yapilisini"
]);

export function lookupExerciseForm(exerciseName, { database = getDb() } = {}) {
  const candidates = [extractExerciseQuery(exerciseName), String(exerciseName || "").trim()].filter(Boolean);
  const exercise = candidates.reduce((match, candidate) => match || findExerciseByName(candidate, { database }), null);
  if (!exercise) return null;

  const approvedAnimation = findApprovedExerciseAnimation(exercise.id, { database });
  return {
    exercise,
    animation: approvedAnimation ? { ...approvedAnimation, creditText: formatMediaCredit(approvedAnimation) } : null
  };
}

export function formatExerciseFormSummary(exercise) {
  return [
    exercise.name,
    `Hedef: ${exercise.target || "belirtilmemis"} | Ekipman: ${exercise.equipment || "belirtilmemis"}`,
    "",
    exercise.instructions_tr || exercise.instructions_en || "Bu hareket icin aciklama bulunamadi."
  ].join("\n");
}

function formatMediaCredit(animation) {
  return [
    "Not: Animasyon genel gorsel referanstir; kisiye ozel teknik degerlendirme degildir.",
    `Medya: ${animation.attribution}`,
    `Kaynak: ${animation.sourceUrl}`,
    `Lisans: ${animation.license} - ${animation.licenseUrl}`
  ].join("\n");
}

function extractExerciseQuery(value) {
  return String(value || "")
    .toLocaleLowerCase("tr-TR")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replaceAll("ı", "i")
    .replace(/[^\p{L}\p{N}\s/-]/gu, " ")
    .split(/\s+/)
    .filter((word) => word && !FORM_QUERY_WORDS.has(word))
    .join(" ");
}
