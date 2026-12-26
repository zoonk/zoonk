import { randomUUID } from "node:crypto";
import { type AiExit, watchAiExits } from "@zoonk/ai/ai-lock";
import { writeReportComment } from "@zoonk/ai/tasks/schools/write-report-comment";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeOneSchool } from "../_test-utils/one-school";
import { type OneSchool, writeColumns } from "../_test-utils/term-marks";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { AI_CONSENT } from "../ai/may-use-ai";
import { readYear } from "../years/saved-year";
import { draftComment, takeCommentsToDraft } from "./draft-comment";
import { draftComments, saveComment, seeReports } from "./reports";

vi.mock("@zoonk/ai/tasks/schools/write-report-comment", { spy: true });

const AVA = ["Ava", "Moss"] as const;
const BEN = ["Ben", "Ito"] as const;
const CHLOE = ["Chloe", "Adeyemi"] as const;

/** Two right answers each to a skill, so there's something of their own to say. */
async function answerTwice(school: OneSchool) {
  const skill = await skillFixture();
  const { rules } = await school.within((client) => readYear(client, school.yearId));
  const answeredAt = new Date(`${rules.terms[0]?.starts}T18:00:00Z`);

  await school.within(async (client) => {
    const classId = school.classId("6A");

    const { id: assignmentId } = foundRow(
      await client
        .insert(tables.assignments)
        .values({ classId, classSubjectId: school.subjectId("6A", "math"), kind: "practice" })
        .returning(),
    );

    for (const name of [AVA, BEN, CHLOE]) {
      const personId = school.personId(name);
      const enrollmentId = school.enrollmentId(name);

      // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
      const { id: workId } = await client
        .insert(tables.works)
        .values({ assignmentId, classId, enrollmentId, personId, state: "finished" })
        .returning()
        .then(foundRow);

      // oxlint-disable-next-line no-await-in-loop -- See above.
      await client
        .insert(tables.workAnswers)
        .values(
          ["first", "second"].map((questionKey) => ({
            answeredAt,
            assignmentId,
            personId,
            questionKey,
            skillId: skill.id,
            submissionId: randomUUID(),
            verdict: "right" as const,
            via: "screen" as const,
            workId,
          })),
        );
    }
  });
}

describe("a teacher asks for drafts of a class's comments", { timeout: 60_000 }, () => {
  let school: OneSchool;
  let ofTerm: { classSubjectId: string; termKey: string };

  beforeEach(async () => {
    school = await makeOneSchool({
      classes: [{ grade: "6", name: "6A", students: [AVA, BEN, CHLOE], subjects: ["math"] }],
    });

    ofTerm = { classSubjectId: school.subjectId("6A", "math"), termKey: "1" };

    await writeColumns(school, [
      {
        className: "6A",
        marks: [
          [AVA, 90],
          [BEN, 40],
          [CHLOE, 75],
        ],
        subject: "math",
        termKey: "1",
        title: "Ava’s ratios poster",
      },
    ]);

    await answerTwice(school);

    vi.mocked(writeReportComment).mockImplementation(
      async ({ facts }) =>
        ({
          data: {
            sentences: [
              { factIds: [facts[0]?.id ?? ""], text: "NAME compares two ratios with a drawing." },
              { factIds: [facts[1]?.id ?? ""], text: "Next, NAME can explain one aloud." },
              { factIds: [], text: "NAME was often tired." },
            ],
          },
        }) as Awaited<ReturnType<typeof writeReportComment>>,
    );
  });

  afterEach(() => {
    vi.mocked(writeReportComment).mockReset();
  });

  async function turnOn() {
    await db
      .update(tables.schools)
      .set({ settings: { aiTools: { comments: true } } })
      .where(eq(tables.schools.id, school.schoolId));
  }

  const askForAll = () => changeSchool(draftComments, { ...ofTerm, enrollmentId: null });

  /** Only this school's, whatever other tests owe at the same time. */
  async function writeDrafts() {
    const taken = await takeCommentsToDraft(new Date(Date.now() + 1000));

    for (const draft of taken.filter(({ schoolId }) => schoolId === school.schoolId)) {
      // oxlint-disable-next-line no-await-in-loop -- One draft after another.
      await draftComment(draft);
    }
  }

  async function readTexts() {
    const answer = await askSchool(seeReports, ofTerm);
    const students = answer.status === "ready" ? answer.data.students : [];
    return Object.fromEntries(students.map(({ name, state, text }) => [name.short, [state, text]]));
  }

  it("asks no model while the school has it off, and offers nothing", async () => {
    const exits: AiExit[] = [];
    const stop = watchAiExits((exit) => exits.push(exit));

    await expect(askForAll()).resolves.toStrictEqual({
      reason: "nothingToDraft",
      status: "refused",
    });

    const answer = await askSchool(seeReports, ofTerm);
    stop();

    expect(answer).toMatchObject({ data: { canDraft: false }, status: "ready" });
    expect(writeReportComment).not.toHaveBeenCalled();
    expect(exits).toStrictEqual([]);
  });

  it("sends no name, keeps only what a fact backs, and leaves out whose family said no", async () => {
    await turnOn();

    await school.within((client) =>
      client
        .insert(tables.schoolConsents)
        .values({
          answer: false,
          answeredAt: new Date(),
          answeredBy: "Mina Ito",
          personId: school.personId(BEN),
          proof: {},
          purpose: AI_CONSENT,
        })
        .returning()
        .then(foundRow),
    );

    await expect(askForAll()).resolves.toMatchObject({ data: { asked: 2 }, status: "ready" });

    await writeDrafts();

    await expect(readTexts()).resolves.toStrictEqual({
      Ava: ["draft", "Ava compares two ratios with a drawing. Next, Ava can explain one aloud."],
      Ben: ["empty", ""],
      Chloe: [
        "draft",
        "Chloe compares two ratios with a drawing. Next, Chloe can explain one aloud.",
      ],
    });

    const sent = vi.mocked(writeReportComment).mock.calls.map(([params]) => params);

    // The names go along only to be taken out before anything is sent.
    expect(new Set(sent.map(({ names }) => names.at(-1)))).toStrictEqual(
      new Set(["Adeyemi", "Moss"]),
    );
  });

  it("never writes over words the teacher kept while the draft was on its way, or before", async () => {
    await turnOn();
    await askForAll();
    const own = { ...ofTerm, enrollmentId: school.enrollmentId(AVA), text: "My own words." };
    await changeSchool(saveComment, own);
    await writeDrafts();

    const kept = await readTexts();

    expect(kept.Ava).toStrictEqual(["done", "My own words."]);

    // Asked for another, hers stay on the report until she keeps the new one.
    await changeSchool(draftComments, { ...ofTerm, enrollmentId: own.enrollmentId });
    await writeDrafts();

    const { comment, commentDraft } = await school.within((client) =>
      client.query.termResults
        .findFirst({ where: { enrollmentId: own.enrollmentId } })
        .then(foundRow),
    );

    expect([comment, commentDraft]).toStrictEqual([
      "My own words.",
      "Ava compares two ratios with a drawing. Next, Ava can explain one aloud.",
    ]);
  });
});
