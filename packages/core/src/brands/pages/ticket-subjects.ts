import { CsvError } from "csv-parse";
import { parse } from "csv-parse/sync";

const MAX_BYTES = 5_000_000;
const SAMPLE = 100;
const MAX_LENGTH = 180;
const subjectColumns = new Set(["subject", "ticket subject", "title", "assunto", "asunto"]);
const people = /(?:^| )(?:name|requester|sender|customer|author|contact|nome|nombre)(?: |$)/u;

function clean(subject: string, names: Set<string>) {
  return subject
    .normalize("NFKC")
    .replaceAll(/(?:https?:\/\/|www\.)\S+|\S*[@#]\S*|\S*\p{N}\S*|\S+\.\p{L}{2,}\b\S*/giu, " ")
    .replaceAll(/\b(?:from|for|by|de|para|name|nome|nombre)[: ]+\p{Lu}[\p{L}'-]*/gu, " ")
    .replaceAll(/\p{Lu}[\p{L}'-]+(?:\s+\p{Lu}[\p{L}'-]+)+/gu, " ")
    .replaceAll(/[\p{L}'-]+/gu, (word, offset: number) =>
      names.has(word.toLowerCase()) || (offset > 0 && /^\p{Lu}/u.test(word)) ? " " : word,
    )
    .replaceAll(/\s+/gu, " ")
    .trim()
    .slice(0, MAX_LENGTH);
}
export function ticketSubjects(csv: string) {
  if (Buffer.byteLength(csv) > MAX_BYTES) {
    return null;
  }

  try {
    const [header, ...rows] = parse(csv, { bom: true, skip_empty_lines: true, trim: true });
    const fields = header?.map((field) => field.toLowerCase().replaceAll("_", " ")) ?? [];
    const index = fields.findIndex((field) => subjectColumns.has(field));

    if (index === -1) {
      return null;
    }

    const personal = fields.flatMap((field, position) => (people.test(field) ? [position] : []));
    const eligible = rows.filter((row) => row[index]?.trim());
    const total = eligible.length;
    const read = Math.min(SAMPLE, total);
    const tickets = [];

    for (let position = 0; position < read; position += 1) {
      const row = eligible[Math.round((position * (total - 1)) / Math.max(1, read - 1))];
      const subject = row?.[index];

      if (row && subject) {
        const names = new Set(
          personal.flatMap(
            (column) =>
              row[column]
                ?.normalize("NFKC")
                .toLowerCase()
                .split(/[^\p{L}]+/u) ?? [],
          ),
        );

        const text = clean(subject, names);

        if (/\p{L}/u.test(text)) {
          tickets.push(text);
        }
      }
    }

    return tickets.length > 0 ? { tickets, total } : null;
  } catch (error) {
    if (!(error instanceof CsvError)) {
      throw error;
    }

    return null;
  }
}
