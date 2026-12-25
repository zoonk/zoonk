import { describe, expect, it } from "vitest";
import { type ApiRequest } from "./http.ts";
import { type LawLessonsCommand, runLawLessons } from "./law-lessons.ts";

const row = (id: string, place: string, language: string, contentStatus = "pending") => ({
  contentStatus,
  id,
  identityKey: `teams-law:us-ladders:${place}`,
  language,
  title: `${place} in ${language}`,
});

const ROWS = [
  row("en-check", "check", "en"),
  row("en-2", "2", "en"),
  row("es-1", "1", "es"),
  row("en-1", "1", "en", "completed"),
  { ...row("food-1", "1", "en"), identityKey: "teams-law:us-food:1" },
  { ...row("gb-1", "1", "en"), identityKey: "teams-law:gb-ladders:1" },
];

/** Of a law that came with today's release, which nobody's daily round has met. */
const NEW_LAW = { ...row("new-1", "1", "en"), identityKey: "teams-law:us-new:1" };

function lessonsApi() {
  const proposals: unknown[] = [];
  let isKept = false;

  const send = async (request: ApiRequest): Promise<Record<string, unknown>> => {
    const { path } = request;
    const body = "body" in request ? request.body : {};

    if (path === "/staff/law-courses") {
      isKept = true;
      return { opened: 0, outlined: 1 };
    }

    if (path === "/staff/content-fixes") {
      proposals.push(body);
      return { reviewUrl: "https://admin.example/review" };
    }

    if (path.startsWith("/staff/lessons/")) {
      return { version: 3 };
    }

    if (body.model === "Organization") {
      return { hasMore: false, records: [{ id: "ours" }] };
    }

    const rows = isKept ? [...ROWS, NEW_LAW] : ROWS;
    const offset = Number(body.offset);
    return { hasMore: offset + 1 < rows.length, records: rows.slice(offset, offset + 1) };
  };

  return { proposals, send };
}

const packed = (card: string, places: string[], language = "en") => ({
  card,
  language,
  lessons: places.map((place) => ({ identityKey: `teams-law:${card}:${place}`, screens: [place] })),
});

const LADDERS = packed("us-ladders", ["1", "2", "check"]);

async function run(command: LawLessonsCommand, courses = [LADDERS]) {
  const { proposals, send } = lessonsApi();
  const answer = await runLawLessons({ command, core: () => JSON.stringify(courses), send });
  return { answer, proposals };
}

function fix(id: string, place: string, version: number) {
  return {
    changes: [{ id, model: "Lesson", setScreens: { screens: [place], version } }],
    reason: `${place} in en`,
  };
}

describe(runLawLessons, () => {
  it("lists each course's lessons in the order people take them, its questions last", async () => {
    const { answer } = await run({ action: "list", name: "lawLessons" });

    expect(answer).toMatchObject({
      courses: [
        { card: "gb-ladders" },
        { card: "us-food" },
        {
          card: "us-ladders",
          language: "en",
          lessons: [
            { id: "en-1", isWritten: true },
            { id: "en-2", isWritten: false },
            { id: "en-check", isWritten: false },
          ],
        },
        { language: "es", lessons: [{ id: "es-1" }] },
      ],
    });
  });

  it("sends each lesson to its own language's row, and writes over one only when told to", async () => {
    const command = { action: "send", name: "lawLessons", path: "lessons" } as const;
    const first = await run({ ...command, again: false });

    expect(first.proposals).toMatchObject([
      { fixes: [fix("en-2", "2", 0), fix("en-check", "check", 0)] },
    ]);

    const again = await run({ ...command, again: true });

    expect(again.proposals).toMatchObject([
      { fixes: [fix("en-1", "1", 3), fix("en-2", "2", 0), fix("en-check", "check", 0)] },
    ]);
  });

  it("sends the lessons of a law that came with today's release, before any daily round", async () => {
    const { proposals } = await run(
      { action: "send", again: false, name: "lawLessons", path: "lessons" },
      [packed("us-new", ["1"])],
    );

    expect(proposals).toMatchObject([{ fixes: [fix("new-1", "1", 0)] }]);
  });

  it("asks for one approval for each place in each language", async () => {
    const { proposals } = await run(
      { action: "send", again: true, name: "lawLessons", path: "." },
      [
        LADDERS,
        packed("gb-ladders", ["1"]),
        packed("us-food", ["1"]),
        packed("us-ladders", ["1"], "es"),
      ],
    );

    expect(proposals).toMatchObject([
      {
        fixes: [
          fix("en-1", "1", 3),
          fix("en-2", "2", 0),
          fix("en-check", "check", 0),
          fix("food-1", "1", 0),
        ],
      },
      { fixes: [fix("gb-1", "1", 0)] },
      { fixes: [{ changes: [{ id: "es-1" }] }] },
    ]);
  });

  it("sends nothing while something in the folder has a problem", async () => {
    const { proposals, send } = lessonsApi();

    const sent = runLawLessons({
      command: { action: "send", again: false, name: "lawLessons", path: "lessons" },
      core: () => null,
      send,
    });

    await expect(sent).rejects.toThrow("Nothing was sent.");
    expect(proposals).toStrictEqual([]);
  });
});
