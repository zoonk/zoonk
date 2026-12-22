import { CsvError } from "csv-parse";
import { parse } from "csv-parse/sync";

const MAX_BYTES = 5_000_000;
const SAMPLE = 100;
const MAX_LENGTH = 180;
/** Read before cleaning, so one huge cell costs no more than any other. */
const MAX_CELL = 500;
const MAX_PERSON_COLUMNS = 8;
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

const PERSON_COLUMN =
  /(?:^|[ -])(?:name|requester|submitter|reporter|sender|user|from|by|assignee|agent|customer|author|contact|nome|cliente|solicitante|nombre|kunde|absender|nom|client|expéditeur|mittente|imię|klient|nadawca|ad|müşteri|gönderen)(?:[ -]|$)|名|様|顧客|送信者|이름|고객|보낸/u;

const CONTACT = /(?:https?:\/\/|www\.)\S+|\S*@\S*/giu;
/** An order, invoice or phone number. "2FA" and "error 404" say what the problem is, so they stay. */
const LONG_NUMBER = /#\S*\p{N}\S*|\S*\p{N}(?:[^\s\p{N}]*\p{N}){3,}\S*/gu;
const NO_WORD_SPACES = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;
const MIN_NAME_LENGTH = 2;

export type Ticket = {
  /** Its sender's, from the file's own columns: already gone from `text`. */
  names: string[];
  text: string;
};

function withoutName(text: string, name: string): string {
  const literal = name.replaceAll(/[$()*+.?[\\\]^{|}]/gu, String.raw`\$&`);

  const pattern = NO_WORD_SPACES.test(name)
    ? literal
    : String.raw`(?<![\p{L}\p{N}])${literal}(?![\p{L}\p{N}])`;

  return text.replaceAll(new RegExp(pattern, "giu"), " ");
}

function clean(subject: string, names: readonly string[]): string {
  const text = subject.normalize("NFKC").replaceAll(CONTACT, " ").replaceAll(LONG_NUMBER, " ");

  return names
    .reduce((rest, name) => withoutName(rest, name), text)
    .replaceAll(/\s+/gu, " ")
    .trim()
    .slice(0, MAX_LENGTH);
}

function readNames(row: readonly string[], columns: readonly number[]): string[] {
  const words = columns.flatMap(
    (column) =>
      row[column]
        ?.slice(0, MAX_CELL)
        .normalize("NFKC")
        .split(/[^\p{L}]+/u) ?? [],
  );

  return [...new Set(words)].filter((word) => word.length >= MIN_NAME_LENGTH);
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
    people: fields
      .flatMap((field, position) =>
        position !== index && PERSON_COLUMN.test(field) ? [position] : [],
      )
      .slice(0, MAX_PERSON_COLUMNS),
    rows: rows.slice(1).filter((row) => row[index]),
  };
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
    const names = readNames(row, found.people);
    return { names, text: clean((row[found.index] ?? "").slice(0, MAX_CELL), names) };
  }).filter((ticket) => /\p{L}/u.test(ticket.text));

  return tickets.length > 0 ? { tickets, total } : null;
}
