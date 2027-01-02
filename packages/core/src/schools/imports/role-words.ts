import { normalizeString } from "@zoonk/utils/string";

export type ListRole =
  | "coordinator"
  | "counselor"
  | "finance"
  | "office"
  | "principal"
  | "substitute"
  | "teacher";

/** The first one a job's words match, so "assistant principal" isn't a teacher's assistant. */
const ROLES: readonly (readonly [ListRole, RegExp])[] = [
  [
    "substitute",
    /substitut|supply|suplente|eventual|vertretung|remplacant|supplente|vekil|zastep|代替|기간제/u,
  ],
  [
    "principal",
    /principal|head ?(?:teacher|master|mistress)|diret|direc|dirett|schulleit|proviseur|dyrektor|mudur|校長|교장|교감|教頭/u,
  ],
  ["coordinator", /coord|koordin|supervis|pedagog|jefe de|主任|부장/u],
  ["counselor", /counsel|orientad|psicolog|psycholog|berat|conseill|rehber|カウンセラ|상담/u],
  [
    "finance",
    /financ|contab|account|bursar|tesour|tesorer|buchhalt|comptab|muhasebe|ksiegow|経理|회계/u,
  ],
  ["office", /secretar|office|admin|registr|sekret|secretair|segreter|sekreter|事務|행정/u],
  [
    "teacher",
    /teach|profess|profes|docente|maestr|lehr|enseign|insegn|nauczyc|ogretm|tutor|instruct|教|교사|先生/u,
  ],
];

const STUDENT =
  /^(?:student|pupil|learner|aluno|aluna|alumno|alumna|estudiante|eleve|schuler|schulerin|alunno|alunna|uczen|uczennica|ogrenci|児童|生徒|学生|학생)s?$/u;

export function readRole(text: string): ListRole | "student" | null {
  const words = normalizeString(text);

  if (STUDENT.test(words)) {
    return "student";
  }

  return ROLES.find(([, pattern]) => pattern.test(words))?.[0] ?? null;
}

const LEFT =
  /transfer|traslad|inativ|inactiv|withdr|left|baja|evad|desist|cancel|abandon|former|abgang|ehemal|parti|radie|ritirat|ayrild|skresl|転出|退学|전출|자퇴/u;

/** "Transferido", "Withdrawn", "Baja": they're still in the old system's list. */
export function saysTheyLeft(text: string): boolean {
  return LEFT.test(normalizeString(text));
}
