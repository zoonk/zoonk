import "server-only";
import { toCsv } from "@/lib/to-csv";
import { describeFiles } from "@zoonk/core/schools/data/describe-tables";
import { type Records } from "@zoonk/core/schools/data/take-records";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { type ListedStudent, type Writer, writeStartPage, writeStudentPage } from "./record-pages";
import { getRecordWords } from "./record-words";

type RecordFile = {
  compress?: boolean;
  input: AsyncIterable<string> | Uint8Array | string;
  name: string;
};

type Tables = NonNullable<Records["tables"]>;
type Table = Awaited<ReturnType<Tables["next"]>>;

/** Tells two students with one name apart. */
const ID_ENDING = 6;

/** A name a computer takes as a file's, whatever the person is called. */
export function toFileName(name: string): string {
  return name.replaceAll(/[\\/:*?"<>|\p{C}]/gu, " ").trim() || "-";
}

/** One table is many pages, and all of them go in one file. */
async function* writeTable(
  tables: Tables,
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

async function* listTables(tables: Tables, folder: string): AsyncGenerator<RecordFile> {
  let current: Table = await tables.next();

  while (!current.done) {
    const { value } = current;
    let after: Table | null = null;

    yield {
      compress: true,
      input: writeTable(tables, value, (next) => {
        after = next;
      }),
      name: `${folder}/${value.name}.csv`,
    };

    // The file was read to its end by now, so what follows it is known.
    current = after ?? { done: true, value: undefined };
  }
}

/** Each student's page, with what they handed in when nothing else brings it. */
async function* listStudentPages({
  isChild,
  listed,
  records: { readFile, students },
  writer,
}: {
  isChild: boolean;
  /** Filled as they're written, for the page that lists them. */
  listed: ListedStudent[];
  records: Records;
  writer: Writer;
}): AsyncGenerator<RecordFile> {
  const taken = new Set<string>();

  for await (const student of students) {
    const plain = toFileName(student.name);
    const own = taken.has(plain) ? `${plain} (${student.id.slice(-ID_ENDING)})` : plain;
    const name = `${toFileName(writer.words.studentsFolder)}/${own}.html`;
    taken.add(plain);
    listed.push({ className: student.years[0]?.className ?? "", file: name, name: student.name });

    yield { compress: true, input: writeStudentPage(student, writer), name };

    const files = student.years.flatMap(({ work }) => work.flatMap((one) => one.files));
    yield* readFiles(isChild ? files : [], readFile);
  }
}

async function* readFiles(
  paths: readonly string[],
  readFile: Records["readFile"],
): AsyncGenerator<RecordFile> {
  for (const name of paths) {
    // oxlint-disable-next-line no-await-in-loop -- One in memory at a time.
    const input = await readFile(name);

    if (input) {
      yield { input, name };
    }
  }
}

/**
 * Every file of a school's records, or of one child's, made as it's sent: a page for each student, what anyone
 * sent, each table, and the page to open first.
 */
export async function* listRecordFiles({
  locale,
  records,
  today,
}: {
  locale: SupportedLocale;
  records: Records;
  today: string;
}): AsyncGenerator<RecordFile> {
  const { files, name, readFile, tables } = records;
  const writer = { locale, words: await getRecordWords(locale) };
  const listed: ListedStudent[] = [];

  yield* listStudentPages({ isChild: tables === null, listed, records, writer });

  if (!tables || !files) {
    return;
  }

  for await (const paths of files) {
    yield* readFiles(paths, readFile);
  }

  const folder = toFileName(writer.words.tables);
  const held = new Set<string>();

  for await (const file of listTables(tables, folder)) {
    held.add(file.name.slice(folder.length + 1, -".csv".length));
    yield file;
  }

  yield {
    compress: true,
    input: writeStartPage({
      files: describeFiles(),
      folder,
      name,
      students: listed,
      tables: held,
      today,
      writer,
    }),
    name: `${toFileName(writer.words.startHere)}.html`,
  };
}
