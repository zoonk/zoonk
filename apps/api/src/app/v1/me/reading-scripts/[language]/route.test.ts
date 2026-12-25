import { db, eq, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";
import { mockSession } from "../../../../../../../../packages/core/src/_test-utils/mock-session";
import { serbianLessonFixture } from "../../../../../../../../packages/core/src/language/reading-script/_test-utils/serbian-lesson";
import { GET as readLesson } from "../../../library/lessons/[lessonId]/route";
import { PUT as putReadingScript } from "./route";

vi.mock("@zoonk/core/users/get-session", () => import("@/_test-utils/account-session"));

// The tutor's suggestion labels come from next-intl's extracted messages, which Vitest's runtime
// can't load; the lesson's own text is what this file checks.
vi.mock("@zoonk/player/questions/tutor-suggestion-words", () => ({
  wordTutorSuggestions: vi.fn(async () => []),
}));

const CYRILLIC = /\p{Script=Cyrillic}/u;

function put({ body, language }: { body: unknown; language: string }) {
  return putReadingScript(
    new NextRequest(`http://localhost/v1/me/reading-scripts/${language}`, {
      body: JSON.stringify(body),
      method: "PUT",
    }),
    { params: Promise.resolve({ language }) },
  );
}

/** What a learner reads: every value but ids and the Cyrillic choice's own sample. */
function readText(value: unknown): string {
  return JSON.stringify(value, (key, item: unknown) =>
    key === "id" || key === "scriptChoices" ? undefined : item,
  );
}

describe("PUT /v1/me/reading-scripts/{language}", () => {
  it("saves the script once and answers the same when it's sent again", async () => {
    const user = await userFixture();
    mockSession(user.id);

    const [first, again] = [
      await put({ body: { readingScript: "Latn" }, language: "sr" }),
      await put({ body: { readingScript: "Latn" }, language: "sr" }),
    ];

    expect([first.status, again.status]).toStrictEqual([200, 200]);
    await expect(first.json()).resolves.toStrictEqual({ language: "sr", readingScript: "Latn" });
    await expect(again.json()).resolves.toStrictEqual({ language: "sr", readingScript: "Latn" });

    const rows = db.$count(tables.learnerLanguages, eq(tables.learnerLanguages.userId, user.id));

    await expect(rows).resolves.toBe(1);
  });

  it("refuses a language written one way with READING_SCRIPT_NOT_OFFERED", async () => {
    const user = await userFixture();
    mockSession(user.id);

    const response = await put({ body: { readingScript: "Latn" }, language: "ru" });

    expect(response.status).toBe(422);

    await expect(response.json()).resolves.toMatchObject({
      error: { code: "READING_SCRIPT_NOT_OFFERED" },
    });
  });

  it("serves a Latin reader's lesson with no Cyrillic outside ids", async () => {
    const [{ lesson }, user] = await Promise.all([serbianLessonFixture(), userFixture()]);
    mockSession(user.id);

    await put({ body: { readingScript: "Latn" }, language: "sr" });

    const response = await readLesson(
      new Request(`http://localhost/v1/library/lessons/${lesson.id}`),
      { params: Promise.resolve({ lessonId: lesson.id }) },
    );

    const body: unknown = await response.json();

    expect(response.status).toBe(200);
    expect(body).toMatchObject({ lesson: { readingScript: "Latn", title: "Pozdravi" } });
    expect(readText(body)).not.toMatch(CYRILLIC);
  });
});
