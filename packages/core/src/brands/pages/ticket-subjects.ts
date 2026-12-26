import { CsvError } from "csv-parse";
import { parse } from "csv-parse/sync";
import { withoutNames } from "../_utils/customer-names";

const MAX_BYTES = 5_000_000;
const SAMPLE = 100;
const MAX_LENGTH = 180;
/** Read before cleaning, so one huge cell costs no more than any other. */
const MAX_CELL = 500;
const DELIMITERS = [",", ";", "\t"];

/** What help desks call the column, in the languages we support. */
const SUBJECT_COLUMNS = new Set([
  "subject",
  "ticket subject",
  "title",
  "summary",
  "assunto",
  "título",
  "asunto",
  "betreff",
  "titel",
  "objet",
  "sujet",
  "titre",
  "oggetto",
  "titolo",
  "temat",
  "tytuł",
  "konu",
  "başlık",
  "件名",
  "タイトル",
  "제목",
]);

const PERSON_WORDS = new Set([
  "name",
  "requester",
  "submitter",
  "reporter",
  "sender",
  "user",
  "from",
  "by",
  "assignee",
  "agent",
  "customer",
  "author",
  "contact",
  "nome",
  "sobrenome",
  "nombre",
  "apellido",
  "apellidos",
  "cliente",
  "solicitante",
  "remetente",
  "remitente",
  "usuário",
  "usuario",
  "agente",
  "atribuído",
  "asignado",
  "por",
  "vorname",
  "nachname",
  "kunde",
  "kunden",
  "kundenname",
  "absender",
  "benutzer",
  "anfragender",
  "anfragesteller",
  "mitarbeiter",
  "bearbeiter",
  "von",
  "nom",
  "prénom",
  "client",
  "demandeur",
  "expéditeur",
  "utilisateur",
  "assigné",
  "par",
  "cognome",
  "richiedente",
  "mittente",
  "utente",
  "assegnatario",
  "imię",
  "nazwisko",
  "klient",
  "zgłaszający",
  "nadawca",
  "użytkownik",
  "ad",
  "adı",
  "soyad",
  "soyadı",
  "müşteri",
  "gönderen",
  "eden",
  "kullanıcı",
  "성",
]);

/** Alone it names a person, but "Canal de contato" is how they wrote. */
const CONTACT_COLUMNS = new Set(["contato", "contacto", "contatto", "kontakt"]);

const JOINED_PERSON_WORD =
  /名|姓|様|氏|顧客|送信者|依頼者|担当者|リクエスタ|ユーザー|이름|성명|고객|보낸|요청자|신청자|문의자|작성자|담당자|사용자/u;

export const CONTACT = /(?:https?:\/\/|www\.)\S+|\S*@\S*/giu;
/** An order, invoice or phone number. "2FA" and "error 404" say what the problem is, so they stay. */
const LONG_NUMBER = /#\S*\p{N}\S*|\S*\p{N}(?:[^\s\p{N}]*\p{N}){3,}\S*/gu;

export type Ticket = {
  /** Its sender's, as the file's own columns write them: already gone from `text`. */
  names: string[];
  text: string;
};

function clean(subject: string, names: readonly string[]): string {
  const text = subject
    .slice(0, MAX_CELL)
    .normalize("NFKC")
    .replaceAll(CONTACT, " ")
    .replaceAll(LONG_NUMBER, " ");

  return withoutNames(text, names).replaceAll(/\s+/gu, " ").trim().slice(0, MAX_LENGTH);
}

function holdsPerson(field: string): boolean {
  return (
    CONTACT_COLUMNS.has(field) ||
    JOINED_PERSON_WORD.test(field) ||
    field.split(/[ -]/u).some((word) => PERSON_WORDS.has(word))
  );
}

/** A file separates its columns the way its first line does most. */
function findDelimiter(csv: string): string {
  const [line = ""] = csv.split("\n", 1);
  const counts = DELIMITERS.map((mark) => line.split(mark).length);
  return DELIMITERS[counts.indexOf(Math.max(...counts))] ?? ",";
}

function readRows(csv: string): string[][] | null {
  try {
    return parse(csv, {
      bom: true,
      delimiter: findDelimiter(csv),
      relax_column_count: true,
      relax_quotes: true,
      skip_empty_lines: true,
      trim: true,
    });
  } catch (error) {
    if (!(error instanceof CsvError)) {
      throw error;
    }

    return null;
  }
}

/** The rows with a subject, and which column holds it. A plain list of subjects needs no header. */
function findSubjects(rows: string[][]) {
  const fields = rows[0]?.map((field) => field.toLowerCase().replaceAll("_", " ")) ?? [];
  const index = fields.findIndex((field) => SUBJECT_COLUMNS.has(field));

  if (index === -1) {
    return rows.every((row) => row.length === 1) ? { index: 0, people: [], rows } : null;
  }

  return {
    index,
    people: fields.flatMap((field, position) =>
      position !== index && holdsPerson(field) ? [position] : [],
    ),
    rows: rows.slice(1).filter((row) => row[index]),
  };
}

/** The same from questions someone typed or pasted, one on each line. */
export function typedQuestions(text: string): { tickets: Ticket[]; total: number } | null {
  const questions = text
    .split("\n")
    .map((line) => clean(line, []))
    .filter((question) => /\p{L}/u.test(question));

  const tickets = questions.slice(0, SAMPLE).map((question) => ({ names: [], text: question }));
  return tickets.length > 0 ? { tickets, total: questions.length } : null;
}

/**
 * Up to 100 ticket subjects spread evenly over the file, and how many it has. Everything else in it
 * is left behind here, and so are the sender's names, addresses, links and long numbers.
 */
export function ticketSubjects(csv: string): { tickets: Ticket[]; total: number } | null {
  if (Buffer.byteLength(csv) > MAX_BYTES) {
    return null;
  }

  const rows = readRows(csv);
  const found = rows && findSubjects(rows);

  if (!found) {
    return null;
  }

  const total = found.rows.length;
  const read = Math.min(SAMPLE, total);

  const tickets = Array.from({ length: read }, (_, position) => {
    const row = found.rows[Math.round((position * (total - 1)) / Math.max(1, read - 1))] ?? [];
    const names = found.people.map((column) => (row[column] ?? "").slice(0, MAX_CELL));
    return { names, text: clean(row[found.index] ?? "", names) };
  }).filter((ticket) => /\p{L}/u.test(ticket.text));

  return tickets.length > 0 ? { tickets, total } : null;
}
