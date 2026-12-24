import "server-only";
import { toCsv } from "@/lib/to-csv";
import { type takeRecords } from "@zoonk/core/schools/data/take-records";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { type ListedStudent, writeStartPage, writeStudentPage } from "./record-pages";
import { getRecordWords } from "./record-words";

type Records = Extract<Awaited<ReturnType<typeof takeRecords>>, { status: "ready" }>["data"];
type RecordFile = { input: AsyncIterable<string> | Uint8Array | string; name: string };
type Table = Awaited<ReturnType<Records["tables"]["next"]>>;

/** A name a computer takes as a file's, whatever the person is called. */
export function toFileName(name: string): string {
  return name.replaceAll(/[\\/:*?"<>|\p{C}]/gu, " ").trim() || "-";
}

/** One table is many pages, and all of them go in one file. */
async function* writeTable(
  tables: Records["tables"],
  first: Extract<Table, { done?: false }>["value"],
  onEnd: (next: Table) => void,
): AsyncGenerator<string> {
  yield toCsv([first.header, ...first.rows]);

  for (;;) {
    // oxlint-disable-next-line no-await-in-loop -- The next page follows this one in the same file.
    const next: Table = await tables.next();

    if (next.done || next.value.name !== first.name) {
      onEnd(next);
      return;
    }

    yield toCsv(next.value.rows).slice(1);
  }
}

async function* listTables(tables: Records["tables"], folder: string): AsyncGenerator<RecordFile> {
  let current: Table = await tables.next();

  while (!current.done) {
    const { value } = current;
    let after: Table | null = null;

    yield {
      input: writeTable(tables, value, (next) => {
        after = next;
      }),
      name: `${folder}/${value.name}.csv`,
    };

    // The file was read to its end by now, so what follows it is known.
    current = after ?? { done: true, value: undefined };
  }
}

/**
 * Every file of a school's records, or of one child's, made as it's sent: a page for each student, what they
 * handed in, each table, and the page to open first.
 */
export async function* listRecordFiles({
  isChild,
  locale,
  records: { name, readFile, students, tables, tablesLeftOut },
  today,
}: {
  isChild: boolean;
  locale: SupportedLocale;
  records: Records;
  today: string;
}): AsyncGenerator<RecordFile> {
  const words = await getRecordWords(locale);
  const listed: ListedStudent[] = [];
  const taken = new Set<string>();

  for await (const student of students) {
    const plain = toFileName(student.name);
    const own = taken.has(plain) ? `${plain} (${student.id.slice(-6)})` : plain;
    const file = `${toFileName(words.studentsFolder)}/${own}.html`;
    taken.add(plain);
    listed.push({ className: student.years[0]?.className ?? "", file, name: student.name });

    yield { input: writeStudentPage(student, { locale, words }), name: file };

    for (const path of student.years.flatMap(({ work }) => work.flatMap(({ files }) => files))) {
      const bytes = await readFile(path);

      if (bytes) {
        yield { input: bytes, name: path };
      }
    }
  }

  yield* listTables(tables, toFileName(words.tables));

  if (!isChild) {
    yield {
      input: writeStartPage({ leftOut: tablesLeftOut, name, students: listed, today, writer: { locale, words } }),
      name: `${toFileName(words.startHere)}.html`,
    };
  }
}
