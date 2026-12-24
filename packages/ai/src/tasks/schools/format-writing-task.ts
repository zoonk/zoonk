import { type OfficialItem, formatOfficialItems } from "../_utils/lesson-curriculum";
import { type WritingKind, type WrittenTask } from "./writing-task-schema";

/** A text of our library a class may read first. Only one in the public domain has an author. */
export type ShelfText = { author: string | null; text: string; title: string };

/** What every task about something to write reads first. */
export type WritingTaskContext = {
  country: string | null;
  grade: string;
  item: OfficialItem;
  /** What a teacher reads each kind for, at this age. */
  readFor: readonly {
    kind: WritingKind;
    points: readonly { criterion: string; description: string }[];
  }[];
  shelf: readonly ShelfText[];
  subject: string;
  /** What the list puts above the item, from the closest: a part of a requirement says little alone. */
  under: readonly string[];
};

export function formatWritingItem({
  grade,
  item,
  subject,
  under,
}: Pick<WritingTaskContext, "grade" | "item" | "subject" | "under">): string[] {
  return [
    `SUBJECT: ${subject}`,
    `GRADE: ${grade}`,
    formatOfficialItems([item]),
    ...(under.length > 0 ? [`UNDER:\n${under.map((text) => `- ${text}`).join("\n")}`] : []),
  ];
}

export function formatReadFor(readFor: WritingTaskContext["readFor"]): string {
  const kinds = readFor.map(
    ({ kind, points }) =>
      `${kind}:\n${points.map(({ criterion, description }) => `- ${criterion}: ${description}`).join("\n")}`,
  );

  return `READ_FOR:\n${kinds.join("\n")}`;
}

function formatShelfText({ author, text, title }: ShelfText): string {
  return `"${title}"${author ? `, by ${author}` : ""}\n${text}`;
}

export function formatShelf(shelf: readonly ShelfText[]): string[] {
  return shelf.length > 0
    ? [
        `SHELF:\n${shelf.map((text, index) => `${index + 1}. ${formatShelfText(text)}`).join("\n\n")}`,
      ]
    : [];
}

/** The task as whoever reads it gets it, with the shelf's words in their places. */
export function formatWrittenTask({
  shelf,
  task: { kind, request, texts, title },
}: {
  shelf: readonly ShelfText[];
  task: WrittenTask;
}): string {
  const shown = texts.map((text) => {
    const found = text.from === "shelf" ? shelf[text.number - 1] : { ...text, author: null };
    return `[${text.from}] ${found ? formatShelfText(found) : "missing"}`;
  });

  return [
    `KIND: ${kind ?? "none of them"}`,
    `TITLE: ${title}`,
    `REQUEST:\n${request}`,
    `TEXTS:\n${shown.join("\n\n")}`,
  ].join("\n\n");
}
