import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { ZOONK_TEAMS_SLUG } from "../../../packages/core/src/teams/zoonk-company.ts";
import { isJsonObject } from "../../../packages/utils/src/json.ts";
import { CliError } from "./errors.ts";
import { type ApiRequest } from "./http.ts";

export type LawLessonsCommand = { name: "lawLessons" } & (
  | { action: "check"; path: string }
  | { action: "list" }
  | { action: "send"; again: boolean; path: string }
);

type Send = (request: ApiRequest) => Promise<Record<string, unknown>>;
type Row = { id: string; identityKey: string; isWritten: boolean; language: string; title: string };
type Course = { card: string; language: string; lessons: Record<string, unknown>[] };

const PAGE = 100;
/** The API lays out this many drawings in one request. */
const MOST_AT_ONCE = 20;
const KEY = /^teams-law:(?<card>[^:]+):(?<place>[^:]+)$/u;

function records(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.filter((entry) => isJsonObject(entry)) : [];
}

function toRow(record: Record<string, unknown>): Row {
  return {
    id: String(record.id),
    identityKey: String(record.identityKey),
    isWritten: record.contentStatus === "completed",
    language: String(record.language),
    title: String(record.title),
  };
}

async function readRows(send: Send): Promise<Row[]> {
  const list = (body: Record<string, unknown>) =>
    send({ body, method: "POST", path: "/staff/records/list" });

  const found = await list({
    fields: ["id"],
    model: "Organization",
    where: [{ field: "slug", op: "eq", value: ZOONK_TEAMS_SLUG }],
  });

  const organizationId = records(found.records)[0]?.id;

  if (typeof organizationId !== "string") {
    throw new CliError("Zoonk's own Teams company isn't there: its migration makes it.");
  }

  const rows: Row[] = [];
  let hasMore = true;

  while (hasMore) {
    // oxlint-disable-next-line no-await-in-loop -- Each page starts where the one before ended.
    const page = await list({
      fields: ["id", "identityKey", "language", "contentStatus", "title"],
      limit: PAGE,
      model: "Lesson",
      offset: rows.length,
      orderBy: { direction: "asc", field: "id" },
      where: [{ field: "organizationId", op: "eq", value: organizationId }],
    });

    rows.push(...records(page.records).map((record) => toRow(record)));
    hasMore = page.hasMore === true;
  }

  return rows.filter(({ identityKey }) => KEY.test(identityKey));
}

function byPlace(left: { place: string }, right: { place: string }): number {
  // The last questions have a name and no number.
  return (Number(left.place) || Infinity) - (Number(right.place) || Infinity) || 0;
}

function listCourses(rows: readonly Row[]) {
  const lessons = rows.map(({ id, identityKey, isWritten, language, title }) => {
    const { card = "", place = "" } = KEY.exec(identityKey)?.groups ?? {};
    return { card, id, isWritten, language, place, title };
  });

  return [...Map.groupBy(lessons, ({ card, language }) => `${card} ${language}`).entries()]
    .toSorted(([left], [right]) => left.localeCompare(right))
    .map(([, course]) => ({
      card: course[0]?.card,
      language: course[0]?.language,
      lessons: course
        .toSorted(byPlace)
        .map(({ id, isWritten, place, title }) => ({ id, isWritten, place, title })),
    }));
}

/** Core holds the rules of a lesson, and this command line runs without it. Its problems go to stderr. */
export function runCore(action: "check" | "pack", path: string): string | null {
  const { status, stdout } = spawnSync(
    "pnpm",
    ["--silent", "--filter", "@zoonk/core", "law-lessons", action, resolve(path)],
    { encoding: "utf8", maxBuffer: Infinity, stdio: ["ignore", "pipe", "inherit"] },
  );

  return status === 0 ? stdout : null;
}

function toCourses(packed: string): Course[] {
  const parsed: unknown = JSON.parse(packed);

  return records(parsed).map(({ card, language, lessons }) => ({
    card: String(card),
    language: String(language),
    lessons: records(lessons),
  }));
}

async function readVersion(row: Row, send: Send): Promise<unknown> {
  if (!row.isWritten) {
    return 0;
  }

  const { version } = await send({ method: "GET", path: `/staff/lessons/${row.id}` });
  return version;
}

/** A place's courses in one language are read and approved together: "br" of "br-food". */
function groupByPlace(courses: readonly Course[]): Course[][] {
  const groups = Map.groupBy(courses, ({ card, language }) => `${card.split("-")[0]} ${language}`);
  return [...groups.values()];
}

/** A lesson is sent as its drawing's program and words, which the API lays out, and the last questions as screens. */
function toChange({ drawn, ...screens }: Record<string, unknown>, version: unknown) {
  return isJsonObject(drawn)
    ? { setDrawing: { ...drawn, version } }
    : { setScreens: { ...screens, version } };
}

async function sendCourses(
  courses: readonly Course[],
  { again, rows, send }: { again: boolean; rows: readonly Row[]; send: Send },
) {
  const cards = courses.map(({ card }) => card);
  const language = courses[0]?.language ?? "";

  const found = courses
    .flatMap(({ lessons }) => lessons)
    .map(({ identityKey, ...content }) => {
      const row = rows.find((one) => one.identityKey === identityKey && one.language === language);

      if (!row) {
        throw new CliError(`No lesson is called ${String(identityKey)} in ${language}.`);
      }

      return { content, row };
    });

  const waiting = found.filter(({ row }) => again || !row.isWritten);

  if (waiting.length === 0) {
    return [{ cards, language, lessons: 0, reviewUrl: null }];
  }

  const fixes = await Promise.all(
    waiting.map(async ({ content, row }) => ({
      changes: [
        { id: row.id, model: "Lesson", ...toChange(content, await readVersion(row, send)) },
      ],
      reason: row.title,
    })),
  );

  const sent = [];

  for (let from = 0; from < fixes.length; from += MOST_AT_ONCE) {
    const some = fixes.slice(from, from + MOST_AT_ONCE);

    // oxlint-disable-next-line no-await-in-loop -- Each lays out as many drawings as one request can.
    const { reviewUrl } = await send({
      body: {
        fixes: some,
        reason: `Our lessons on what laws ask, in ${language}: ${cards.join(", ")}`,
      },
      method: "POST",
      path: "/staff/content-fixes",
    });

    sent.push({ cards, language, lessons: some.length, reviewUrl });
  }

  return sent;
}

export async function runLawLessons({
  command,
  core = runCore,
  send,
}: {
  command: LawLessonsCommand;
  core?: typeof runCore;
  send: Send;
}): Promise<Record<string, unknown>> {
  if (command.action === "list") {
    return { courses: listCourses(await readRows(send)) };
  }

  const packed = core(command.action === "check" ? "check" : "pack", command.path);

  if (packed === null) {
    throw new CliError("Nothing was sent. Fix what's above first.");
  }

  if (command.action === "check") {
    return { problems: 0 };
  }

  // A law that came with today's release has no lessons to write in until the API's daily round.
  await send({ body: {}, method: "POST", path: "/staff/law-courses" });

  const rows = await readRows(send);
  const batches: Awaited<ReturnType<typeof sendCourses>> = [];

  for (const courses of groupByPlace(toCourses(packed))) {
    // oxlint-disable-next-line no-await-in-loop -- One batch at a time, so a refused one says whose it is.
    batches.push(...(await sendCourses(courses, { again: command.again, rows, send })));
  }

  return { batches };
}
