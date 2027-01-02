import { isAway } from "@zoonk/core/schools/attendance/away";
import { type FileGuide } from "@zoonk/core/schools/data/describe-tables";
import { type StudentRecord } from "@zoonk/core/schools/data/read-students";
import { PRIVATE_TABLES } from "@zoonk/core/schools/data/record-tables";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { escapeHtml } from "@zoonk/utils/escape-html";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { type RecordWords } from "./record-words";

type Year = StudentRecord["years"][number];
export type Writer = { locale: SupportedLocale; words: RecordWords };

/** Opens with no internet, on any computer, years from now: one file, with nothing to load. */
const STYLE = `:root{color-scheme:light dark}
body{font:16px/1.5 system-ui,sans-serif;max-width:52rem;margin:0 auto;padding:2rem 1.25rem 4rem}
h1{font-size:2rem;line-height:1.2;margin:0 0 .5rem}h2{margin:2.5rem 0 .5rem}h3{margin:1.5rem 0 .25rem;font-size:1rem}
p{margin:.25rem 0}.quiet{opacity:.7}table{border-collapse:collapse;width:100%}
th,td{text-align:start;padding:.4rem .75rem .4rem 0;border-bottom:1px solid #8884;vertical-align:top}
th{font-weight:500;opacity:.7}a{color:inherit}td:last-child{overflow-wrap:anywhere}.words{white-space:pre-wrap}
input{font:inherit;padding:.6rem .8rem;width:100%;box-sizing:border-box;margin:1.5rem 0 .5rem}
ul{list-style:none;padding:0}li{border-bottom:1px solid #8884}li a{display:block;padding:.6rem 0}
details{border-bottom:1px solid #8884}summary{padding:.6rem 0;cursor:pointer}details table{margin:0 0 1rem}
@media print{input{display:none}body{padding:0}h2{break-after:avoid}tr{break-inside:avoid}}`;

function toPage({ body, locale, title }: { body: string; locale: string; title: string }): string {
  return `<!doctype html><html lang="${locale}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escapeHtml(title)}</title><style>${STYLE}</style></head><body>${body}</body></html>`;
}

function toCells(tag: "td" | "th", row: readonly string[]): string {
  return row.map((cell) => `<${tag}>${escapeHtml(cell)}</${tag}>`).join("");
}

function toTable(header: readonly string[], rows: readonly (readonly string[])[]): string {
  return `<table><thead><tr>${toCells("th", header)}</tr></thead><tbody>${rows
    .map((row) => `<tr>${toCells("td", row)}</tr>`)
    .join("")}</tbody></table>`;
}

function toDay(isoDate: string, locale: SupportedLocale): string {
  return formatIsoDate({ isoDate, locale, today: isoDate, year: "always" });
}

function section(title: string, body: string): string {
  return body && `<h3>${escapeHtml(title)}</h3>${body}`;
}

function toWork(year: Year, { locale, words }: Writer): string {
  return year.work
    .map(({ files, on, reply, subject, title, words: said }) => {
      const links = files
        .map((file) => {
          const name = file.split("/").at(-1) ?? file;

          return `<a href="../${file
            .split("/")
            .map((part) => encodeURIComponent(part))
            .join("/")}">${escapeHtml(name)}</a>`;
        })
        .join(", ");

      return [
        `<p><strong>${escapeHtml(title || subject)}</strong> <span class="quiet">${escapeHtml(subject)}, ${toDay(on, locale)}</span></p>`,
        said && `<p class="words">${escapeHtml(said)}</p>`,
        links && `<p>${escapeHtml(words.files)}: ${links}</p>`,
        reply &&
          `<p>${escapeHtml(words.reply)}: <span class="words">${escapeHtml(reply)}</span></p>`,
      ]
        .filter(Boolean)
        .join("");
    })
    .join("");
}

function toYear(year: Year, writer: Writer): string {
  const { locale, words } = writer;
  const away = year.days.filter(({ meaning }) => isAway(meaning));

  const attendance = [
    year.rolls > 0 && `<p>${escapeHtml(words.attended(year.rolls, away.length))}</p>`,
    year.days.length > 0 &&
      toTable(
        [words.day, "", words.reason],
        year.days.map(({ day, meaning, reason }) => [
          toDay(day, locale),
          words.meanings[meaning],
          reason,
        ]),
      ),
  ];

  return [
    `<h2>${escapeHtml(year.year)}, ${escapeHtml(year.className)}</h2>`,
    section(
      words.grades,
      year.marks.length > 0
        ? toTable(
            [words.subject, words.term, words.title, words.grade],
            year.marks.map(({ subject, term, title, value }) => [subject, term, title, value]),
          )
        : "",
    ),
    section(
      words.results,
      year.results.length > 0
        ? toTable(
            [words.subject, words.term, words.grade, words.comment],
            year.results.map(({ comment, subject, term, value }) => [
              subject,
              term,
              value,
              comment,
            ]),
          )
        : "",
    ),
    section(words.absences, attendance.filter(Boolean).join("")),
    section(words.work, toWork(year, writer)),
  ].join("");
}

/** One student, all their years, newest first. */
export function writeStudentPage(student: StudentRecord, writer: Writer): string {
  const { locale, words } = writer;

  const facts = [
    student.birthDate && `${words.birthDate}: ${toDay(student.birthDate, locale)}`,
    student.homeAddress && `${words.homeAddress}: ${student.homeAddress}`,
    ...student.numbers.map(({ value }) => `${words.number}: ${value}`),
    ...student.adults.map(
      ({ contacts, name, relation }) =>
        `${words.family}: ${[name, words.relation(relation), ...contacts].filter(Boolean).join(", ")}`,
    ),
  ].filter(Boolean);

  const notes = student.notes.map(({ kind, on, words: said }) => [
    toDay(on, locale),
    words.noteKind(kind),
    said,
  ]);

  return toPage({
    body: [
      `<h1>${escapeHtml(student.name)}</h1>`,
      ...facts.map((fact) => `<p>${escapeHtml(String(fact))}</p>`),
      ...student.years.map((year) => toYear(year, writer)),
      notes.length > 0 && `<h2>${escapeHtml(words.notes)}</h2>`,
      notes.length > 0 && toTable([words.day, words.notes, ""], notes),
    ]
      .filter(Boolean)
      .join(""),
    locale,
    title: student.name,
  });
}

/** What few may open, when the school has any of it. */
function toPrivateList(tables: ReadonlySet<string>, words: RecordWords): string {
  const held = PRIVATE_TABLES.filter((table) => tables.has(table));

  const list = held
    .map(
      (table) =>
        `<li><p><strong>${table}.csv</strong> ${escapeHtml(words.fileWords[table])}</p></li>`,
    )
    .join("");

  return (
    list &&
    `<h2>${escapeHtml(words.privateTitle)}</h2><p>${escapeHtml(words.privateHelp)}</p><ul>${list}</ul>`
  );
}

/** Every file of tables that's in here, in one line each, which opens on its columns. */
function toFileGuide({
  files,
  folder,
  tables,
  words,
}: {
  files: readonly FileGuide[];
  folder: string;
  tables: ReadonlySet<string>;
  words: RecordWords;
}): string {
  return files
    .filter(({ name }) => tables.has(name))
    .map(({ columns, name }) => {
      const rows = columns.map(({ name: column, pointsTo, type }) => [
        column,
        words.columnTypes[type],
        pointsTo ? `${pointsTo}.csv` : "",
      ]);

      const href = `${encodeURIComponent(folder)}/${name}.csv`;

      return `<details><summary><a href="${href}">${name}.csv</a> ${escapeHtml(words.fileWords[name])}</summary>${toTable([words.column, words.type, words.pointsTo], rows)}</details>`;
    })
    .join("");
}

/** Works as you type, with no internet. */
const FIND = `const box=document.querySelector("input"),rows=[...document.querySelectorAll(".students li")];const plain=(s)=>s.normalize("NFD").replace(/\\p{M}/gu,"").toLowerCase();box.oninput=()=>{const said=plain(box.value);for(const row of rows)row.hidden=!plain(row.textContent).includes(said)}`;

export type ListedStudent = { className: string; file: string; name: string };

/** The one file to open first: who's in here, and what the rest is. */
export function writeStartPage({
  files,
  folder,
  name,
  students,
  tables,
  today,
  writer: { locale, words },
}: {
  files: readonly FileGuide[];
  /** Where the tables are. */
  folder: string;
  name: string;
  students: readonly ListedStudent[];
  /** The ones that are in here, since an empty one isn't. */
  tables: ReadonlySet<string>;
  today: string;
  writer: Writer;
}): string {
  const list = students
    .toSorted((a, b) => a.name.localeCompare(b.name, locale))
    .map(
      ({ className, file, name: student }) =>
        `<li><a href="${file
          .split("/")
          .map((part) => encodeURIComponent(part))
          .join(
            "/",
          )}">${escapeHtml(student)} <span class="quiet">${escapeHtml(className)}</span></a></li>`,
    )
    .join("");

  return toPage({
    body: [
      `<h1>${escapeHtml(name)}</h1><p class="quiet">${escapeHtml(words.takenOn(toDay(today, locale)))}</p>`,
      `<h2>${escapeHtml(words.students)}</h2><p>${escapeHtml(words.chooseStudent)}</p>`,
      `<input aria-label="${escapeHtml(words.findName)}" placeholder="${escapeHtml(words.findName)}" type="search"><ul class="students">${list}</ul>`,
      `<h2>${escapeHtml(words.tables)}</h2><p>${escapeHtml(words.tablesHelp)}</p><p>${escapeHtml(words.fileHelp)}</p>${toFileGuide({ files, folder, tables, words })}`,
      toPrivateList(tables, words),
      `<script>${FIND}</script>`,
    ]
      .filter(Boolean)
      .join(""),
    locale,
    title: name,
  });
}
