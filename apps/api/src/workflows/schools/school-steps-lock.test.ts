import { type AiLock, getAiLock } from "@zoonk/ai/ai-lock";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { writeSchoolDraftStep } from "./steps/school-draft-steps";
import { readSchoolWritingStep, watchSchoolWordsStep } from "./steps/school-writing-steps";

const locks = vi.hoisted((): (AiLock | undefined)[] => []);

const noteLock = vi.hoisted(() => async () => {
  const { getAiLock: getLock } = await import("@zoonk/ai/ai-lock");
  locks.push(getLock());
});

vi.mock("@zoonk/core/schools/marks/draft-comment", () => ({ draftComment: noteLock }));
vi.mock("@zoonk/core/schools/ai/watch-words", () => ({ watchWords: noteLock }));
vi.mock("@zoonk/core/schools/writing/read-writing", () => ({ readOwedWriting: noteLock }));

const OWED = { rowId: "row", schoolId: "school", tries: 1 };

describe("a step that reads what a student did", () => {
  beforeEach(() => {
    locks.length = 0;
  });

  it("runs with every way to a model closed, whatever a later call inside forgets to ask", async () => {
    expect(getAiLock()).toBeUndefined();

    await readSchoolWritingStep(OWED);
    await watchSchoolWordsStep(OWED);
    await writeSchoolDraftStep(OWED);

    expect(locks).toStrictEqual(Array.from({ length: 3 }, () => ({ allows: "nothing" })));
  });
});
