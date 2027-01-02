import { randomUUID } from "node:crypto";
import { eq, foundRow, matching, tables } from "@zoonk/db";
import {
  itemFixture,
  skillFixture,
  skillPrerequisiteFixture,
} from "@zoonk/testing/fixtures/skills";
import { forbidAi } from "@zoonk/testing/forbid-ai";
import { addIsoDays, getIsoDay } from "@zoonk/utils/calendar-day";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { type z } from "zod";
import { RECORDING_WORDS, askAboutRecording } from "../_test-utils/ask-about-recording";
import { makeHeardItem } from "../_test-utils/heard-item";
import { type SchoolWorld, makeSchoolWorld } from "../_test-utils/school-world";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { workInSchool } from "../access/work-in-school";
import { endHold, holdRecords } from "../data/hold-records";
import { addMarkColumn } from "../marks/columns";
import { saveMarks } from "../marks/save-marks";
import { listMyWork } from "../student/list-my-work";
import { readAssignmentContent } from "./assignment-content";
import { changeDueDay } from "./change-due-day";
import { checkAnswer, checkWork, seeToCheck } from "./check-work";
import { listClassLessons } from "./class-place";
import { getToGive } from "./get-to-give";
import { giveWork, takeBackWork } from "./give-work";
import { loadPracticeToGive } from "./given-activity";
import { addWorkFile, handIn, keepDraft, takeBackHandIn } from "./hand-in";
import { handInFor } from "./hand-in-for";
import { answerGivenLesson, startLesson } from "./play-lesson";
import { answerPractice, finishPractice, seePractice, startPractice } from "./practice";
import { getPracticeToGive } from "./practice-to-give";
import { seeAssignment } from "./see-assignment";
import { seeHandIn } from "./see-hand-in";
import { toJson } from "./to-json";

let world: SchoolWorld;

async function ready<Data>(
  answer: Promise<{ data?: Data; reason?: string; status: string }>,
): Promise<Data> {
  const { data, reason, status } = await answer;

  if (status !== "ready" || data === undefined) {
    throw new Error(`Expected an answer, not ${status} ${reason ?? ""}`);
  }

  return data;
}

function give(work: z.input<typeof giveWork.input>["work"], over = {}) {
  const { classSubjectId, enrollmentId } = world.home;

  return world.as("mathTeacher", () =>
    changeSchool(giveWork, {
      classSubjectId,
      dueOn: null,
      enrollmentIds: [enrollmentId],
      work,
      ...over,
    }),
  );
}

const plants = {
  accepts: ["photo" as const, "text" as const],
  kind: "file" as const,
  prompt: "Write what happened to your two plants.",
  title: "A plant in the dark",
};

/** A day on the made-up school's own clock. */
const inDays = (days: number) =>
  addIsoDays({ day: getIsoDay({ now: new Date(), timeZone: "America/Chicago" }), days });

const inOwnSchool = <T>(run: Parameters<typeof workInSchool<T>>[1]) =>
  workInSchool(world.home.schoolId, run);

const asAva = <T>(act: () => Promise<T>) => world.as("student", act);
const asTeacher = <T>(act: () => Promise<T>) => world.as("mathTeacher", act);

async function stateOf(assignmentId: string) {
  const mine = await asAva(() => ready(askSchool(listMyWork, {})));
  return mine?.work.find(({ id }) => id === assignmentId);
}

/** One student with the same work open on two devices, each knowing only what it was told. */
async function openTwice() {
  const { assignmentId } = await ready(give(plants));

  const keep = (over: string[], text: string) =>
    asAva(() => ready(changeSchool(keepDraft, { assignmentId, over, text })));

  const send = (over: string[], text: string) =>
    asAva(() => changeSchool(handIn, { assignmentId, over, text }));

  const see = () => asAva(() => ready(askSchool(seeHandIn, { assignmentId })));

  await keep([""], "Rain falls.");
  return { assignmentId, keep, see, send };
}

describe("work a teacher gives", () => {
  beforeAll(async () => {
    world = await makeSchoolWorld();
  });

  beforeEach(forbidAi);

  it("gives something to hand in with a text to read first", async () => {
    const texts = [{ text: "A plant bends to the light.", title: "Leaning over" }];
    const { assignmentId } = await ready(give({ ...plants, texts }));

    await expect(asAva(() => ready(askSchool(seeHandIn, { assignmentId })))).resolves.toMatchObject(
      { accepts: plants.accepts, texts: [{ author: null, ...texts[0] }] },
    );
  });

  it("reaches only who it's for, and can be taken back until one of them opens it", async () => {
    const { assignmentId } = await ready(give(plants));

    await expect(stateOf(assignmentId)).resolves.toMatchObject({ isDone: false, isGiven: true });

    await expect(
      asTeacher(() => changeSchool(takeBackWork, { assignmentId })),
    ).resolves.toMatchObject({ status: "ready" });

    await expect(stateOf(assignmentId)).resolves.toBeUndefined();

    const second = await ready(give(plants));

    await asAva(() =>
      changeSchool(keepDraft, { assignmentId: second.assignmentId, over: [""], text: "So" }),
    );

    await expect(
      asTeacher(() => changeSchool(takeBackWork, { assignmentId: second.assignmentId })),
    ).resolves.toStrictEqual({ reason: "started", status: "refused" });
  });

  it("moves to another day, keeps what was handed in, and never to a day that passed", async () => {
    const { assignmentId } = await ready(give({ ...plants }, { dueOn: inDays(1) }));

    await asAva(() => changeSchool(handIn, { assignmentId, over: [""], text: "It bent." }));

    const move = (dueOn: string | null) =>
      asTeacher(() => changeSchool(changeDueDay, { assignmentId, dueOn }));

    const see = () => asTeacher(() => ready(askSchool(seeAssignment, { assignmentId })));

    await expect(move(inDays(3))).resolves.toMatchObject({ status: "ready" });

    await expect(see()).resolves.toMatchObject({
      dueOn: inDays(3),
      students: [{ state: "toCheck" }],
    });

    await expect(asAva(() => ready(askSchool(seeHandIn, { assignmentId })))).resolves.toMatchObject(
      { dueOn: inDays(3) },
    );

    await expect(move(inDays(-1))).resolves.toStrictEqual({
      reason: "dayPassed",
      status: "refused",
    });

    await expect(move(null)).resolves.toMatchObject({ status: "ready" });

    await expect(see()).resolves.toMatchObject({
      days: { lastDay: expect.any(String) },
      dueOn: null,
    });
  });

  it("takes its empty column with it, and stays once it has a grade", async () => {
    const { classSubjectId, enrollmentId } = world.home;

    const giveInGrades = async () => {
      const { assignmentId } = await ready(give(plants));
      const source = { assignmentId, is: "work" as const };
      const column = { classSubjectId, source, termKey: "1", title: "Plants", weight: 1 };
      const { columnId } = await asTeacher(() => ready(changeSchool(addMarkColumn, column)));
      return { assignmentId, columnId };
    };

    const takeBack = (assignmentId: string) =>
      asTeacher(() => changeSchool(takeBackWork, { assignmentId }));

    const empty = await giveInGrades();

    await expect(takeBack(empty.assignmentId)).resolves.toMatchObject({ status: "ready" });

    await expect(
      inOwnSchool(({ db }) =>
        db.$count(tables.markColumns, eq(tables.markColumns.id, empty.columnId)),
      ),
    ).resolves.toBe(0);

    const { assignmentId, columnId } = await giveInGrades();

    await asTeacher(() =>
      ready(
        changeSchool(saveMarks, {
          classSubjectId,
          marks: [
            { columnId, enrollmentId, typed: { is: "mark", value: 88 }, was: { is: "blank" } },
          ],
        }),
      ),
    );

    await expect(
      asTeacher(() => ready(askSchool(seeAssignment, { assignmentId }))),
    ).resolves.toMatchObject({ canTakeBack: false });

    await expect(takeBack(assignmentId)).resolves.toMatchObject({ reason: "graded" });
  });

  it("refuses a student of another class, a day that passed and a lesson for older readers", async () => {
    await expect(
      give(plants, { enrollmentIds: [world.homeElsewhere.enrollmentId] }),
    ).resolves.toStrictEqual({ reason: "nobody", status: "refused" });

    await expect(give(plants, { dueOn: "2026-09-01" })).resolves.toStrictEqual({
      reason: "dayPassed",
      status: "refused",
    });

    await expect(give({ kind: "lesson", lessonId: randomUUID() })).resolves.toStrictEqual({
      reason: "notThere",
      status: "refused",
    });
  });

  it("offers a class of several grades what its oldest can do, and leaves the youngest out", async () => {
    const { classId, classSubjectId, enrollmentId } = world.home;
    const { lessonId } = world.home.given;

    const see = () => asTeacher(() => ready(getToGive({ classSubjectId, lessonId })));

    await expect(see()).resolves.toMatchObject({ isForAll: true, what: { lessonId } });

    const setOthers = (gradeKey: string) =>
      inOwnSchool(({ db }) =>
        db
          .update(tables.enrollments)
          .set({ gradeKey })
          .where(matching.enrollments({ classId, id: { ne: enrollmentId } })),
      );

    await setOthers("1");
    const mixed = await see();
    const nextFor = () => inOwnSchool(({ db }) => listClassLessons({ classSubjectId, db }));
    const before = await nextFor();

    const { assignmentId } = await ready(
      give({ kind: "lesson", lessonId: world.home.given.nextLessonId }, { enrollmentIds: [] }),
    );

    const [saved, after] = [
      await inOwnSchool(({ db }) =>
        db.query.assignments.findFirst({ where: { id: assignmentId } }).then(foundRow),
      ),
      await nextFor(),
    ];

    await setOthers("6");

    // It's the class's lesson all the same, so the next one offered is the one after it.
    expect(saved?.enrollmentIds).toStrictEqual([enrollmentId]);
    expect(after).toStrictEqual([...(before ?? []), world.home.given.nextLessonId]);

    expect(mixed).toMatchObject({ isForAll: false, what: { lessonId } });
    expect(mixed?.students.map((student) => student.enrollmentId)).toStrictEqual([enrollmentId]);
  });

  it("is given once when it's sent twice", async () => {
    const key = randomUUID();
    const { classSubjectId, enrollmentId } = world.home;

    const send = () =>
      asTeacher(() =>
        changeSchool(
          giveWork,
          { classSubjectId, dueOn: null, enrollmentIds: [enrollmentId], work: plants },
          { key },
        ),
      );

    const [first, second] = await Promise.all([send(), send()]);

    expect(first).toStrictEqual(second);
  });

  it("goes from a draft to the teacher and back, and another try starts from what was there", async () => {
    const { assignmentId } = await ready(give(plants));

    await ready(
      asAva(() => changeSchool(keepDraft, { assignmentId, over: [""], text: "The one in the" })),
    );

    await expect(
      asAva(() => changeSchool(handIn, { assignmentId, over: ["The one in the"], text: " " })),
    ).resolves.toStrictEqual({ reason: "empty", status: "refused" });

    const {
      files: [page],
    } = await ready(asAva(() => changeSchool(addWorkFile, { assignmentId, ending: "webp" })));

    const { workId } = await ready(
      asAva(() =>
        changeSchool(handIn, {
          assignmentId,
          over: ["The one in the"],
          text: "The one in the dark is pale.",
        }),
      ),
    );

    // The answer to that press got lost, so they wrote on and pressed again.
    await expect(
      ready(
        asAva(() =>
          changeSchool(handIn, {
            assignmentId,
            over: ["The one in the", "The one in the dark is pale."],
            text: "It's pale.",
          }),
        ),
      ),
    ).resolves.toMatchObject({ workId });

    await expect(asAva(() => ready(askSchool(seeHandIn, { assignmentId })))).resolves.toMatchObject(
      { files: [page], state: "handedIn", text: "It's pale." },
    );

    // A court asked for the school's records, and what was handed in is one of them.
    const held = await ready(
      world.as("principal", () =>
        changeSchool(holdRecords, {
          askedBy: "A court",
          personId: null,
          schoolId: world.home.schoolId,
          until: "2099-12-31",
          why: "A case",
        }),
      ),
    );

    await expect(asAva(() => changeSchool(takeBackHandIn, { workId }))).resolves.toMatchObject({
      reason: "held",
    });

    // A tablet where the page is still open would put other words in their place.
    await expect(
      asAva(() =>
        changeSchool(handIn, { assignmentId, over: ["It's pale."], text: "I don't know." }),
      ),
    ).resolves.toMatchObject({ reason: "held" });

    await expect(asAva(() => ready(askSchool(seeHandIn, { assignmentId })))).resolves.toMatchObject(
      { text: "It's pale." },
    );

    await ready(
      world.as("principal", () =>
        changeSchool(endHold, { holdId: held.id, schoolId: world.home.schoolId }),
      ),
    );

    // Changing their mind is fine until it's read.
    await ready(asAva(() => changeSchool(takeBackHandIn, { workId })));

    await ready(
      asAva(() =>
        changeSchool(handIn, { assignmentId, over: ["It's pale."], text: "It went pale." }),
      ),
    );

    await expect(
      asTeacher(() => ready(askSchool(seeToCheck, { assignmentId }))),
    ).resolves.toMatchObject({ items: [{ files: [page], text: "It went pale.", workId }] });

    await ready(
      asTeacher(() => changeSchool(checkWork, { result: "again", words: "And why?", workId })),
    );

    await expect(asAva(() => changeSchool(takeBackHandIn, { workId }))).resolves.toStrictEqual({
      reason: "checked",
      status: "refused",
    });

    await expect(asAva(() => ready(askSchool(seeHandIn, { assignmentId })))).resolves.toMatchObject(
      { reply: { again: true, words: "And why?" }, state: "open" },
    );

    await expect(stateOf(assignmentId)).resolves.toMatchObject({ isDone: false });

    await ready(
      asAva(() =>
        changeSchool(keepDraft, { assignmentId, over: ["It went pale."], text: "It went pale." }),
      ),
    );

    await expect(asAva(() => ready(askSchool(seeHandIn, { assignmentId })))).resolves.toMatchObject(
      { files: [page], text: "It went pale." },
    );

    // The teacher can't call the first try done once there's another.
    await expect(
      asTeacher(() => changeSchool(checkWork, { result: "done", words: "", workId })),
    ).resolves.toStrictEqual({ reason: "newerTry", status: "refused" });
  });

  it("lets a page change and delete its own words, also when an answer never reached it", async () => {
    const { keep, see } = await openTwice();

    await expect(keep(["Rain falls."], "Snow falls.")).resolves.toMatchObject({ text: null });
    // "Snow falls." got here and its answer didn't.
    await expect(keep(["Rain falls.", "Snow falls."], "Hail.")).resolves.toMatchObject({
      text: null,
    });

    await expect(see()).resolves.toMatchObject({ text: "Hail." });
  });

  it("keeps what was written on another device since, and the words of the page left open", async () => {
    const { keep, see } = await openTwice();
    await keep(["Rain falls."], "Rain falls. It runs to the sea.");
    const both = "Rain falls. It runs to the sea.\n\nThen the sun.";

    await expect(keep(["Rain falls."], "Rain falls. Then the sun.")).resolves.toMatchObject({
      text: both,
    });

    // Its answer got lost, and they wrote on.
    await expect(
      keep(["Rain falls.", "Rain falls. Then the sun."], "Rain falls. Then the sun is back."),
    ).resolves.toMatchObject({ text: "Rain falls. It runs to the sea.\n\nThen the sun is back." });

    await expect(see()).resolves.toMatchObject({
      text: "Rain falls. It runs to the sea.\n\nThen the sun is back.",
    });
  });

  it("keeps both when two devices save at the same moment", async () => {
    const { keep, see } = await openTwice();

    await Promise.all([
      keep(["Rain falls."], "Rain falls. It runs."),
      keep(["Rain falls."], "Rain falls. It dries."),
    ]);

    const { text } = (await see()) ?? { text: "" };

    expect(text).toMatch(/^Rain falls\./u);
    expect(text).toContain("It runs.");
    expect(text).toContain("It dries.");
  });

  it("changes nothing when two texts don't fit in one", async () => {
    const { assignmentId, keep, see } = await openTwice();
    const long = `Rain falls. ${"a".repeat(30_000)}`;
    await keep(["Rain falls."], long);

    await expect(
      asAva(() =>
        changeSchool(keepDraft, {
          assignmentId,
          over: ["Rain falls."],
          text: `Rain falls. ${"b".repeat(30_000)}`,
        }),
      ),
    ).resolves.toStrictEqual({ reason: "tooLong", status: "refused" });

    await expect(see()).resolves.toMatchObject({ text: long });
  });

  it("is never handed in from a page that doesn't show the newest words", async () => {
    const { assignmentId, keep, see, send } = await openTwice();
    const newest = "Rain falls. It runs to the sea.";
    await keep(["Rain falls."], newest);

    await expect(send(["Rain falls."], "Rain falls.")).resolves.toStrictEqual({
      reason: "changed",
      status: "refused",
    });

    await expect(see()).resolves.toMatchObject({ state: "open", text: newest });
    await expect(send([newest], newest)).resolves.toMatchObject({ status: "ready" });

    // Nor is it changed once it's in, from the page that was left open.
    await expect(send(["Rain falls."], "Rain falls. Oh.")).resolves.toMatchObject({
      reason: "changed",
    });

    await expect(
      asAva(() =>
        changeSchool(keepDraft, { assignmentId, over: ["Rain falls."], text: "Rain falls. Oh." }),
      ),
    ).resolves.toMatchObject({
      now: { state: "handedIn", text: newest },
      reason: "handedIn",
      status: "refused",
    });
  });

  it("is handed in by the teacher for a student with no device, and never for another class's", async () => {
    const { assignmentId } = await ready(give(plants));
    const { enrollmentId } = world.home;

    await ready(
      asTeacher(() => changeSchool(handInFor, { assignmentId, ending: null, enrollmentId })),
    );

    await expect(
      asTeacher(() => ready(askSchool(seeAssignment, { assignmentId }))),
    ).resolves.toMatchObject({ students: [{ enrollmentId, state: "toCheck" }] });

    await expect(
      asTeacher(() =>
        changeSchool(handInFor, {
          assignmentId,
          ending: null,
          enrollmentId: world.homeElsewhere.enrollmentId,
        }),
      ),
    ).resolves.toStrictEqual({ reason: "notTheirs", status: "refused" });
  });

  it("finds each age's practice behind any number of other questions, and gives what it showed", async () => {
    const [before, skill] = await Promise.all([skillFixture(), skillFixture()]);
    await skillPrerequisiteFixture({ prerequisiteId: before.id, skillId: skill.id });

    await Promise.all(
      Array.from({ length: 81 }, () => [
        itemFixture({ skillId: before.id, stage: "youngTeens" }),
        itemFixture({ skillId: skill.id }),
      ]).flat(),
    );

    const [forTeens, forChildren, heard] = await Promise.all([
      itemFixture({ skillId: skill.id, stage: "youngTeens" }),
      itemFixture({ skillId: skill.id, stage: "children" }),
      makeHeardItem({ skillId: skill.id }),
    ]);

    const readers = [
      { age: 11, id: forTeens.id },
      { age: 8, id: forChildren.id },
      { age: 6, id: heard.id },
    ];

    const found = await Promise.all(
      readers.map(async ({ age }) => {
        const practice = await getPracticeToGive({ age, askedItemIds: [], skillId: skill.id });
        const itemIds = practice?.questions.map(({ itemId }) => itemId) ?? [];
        const loaded = await loadPracticeToGive({ itemIds, skillId: skill.id });
        return { given: loaded?.copied.length, last: itemIds.at(-1) };
      }),
    );

    // The oldest are asked two of what comes before it first.
    expect(found).toStrictEqual([
      { given: 3, last: forTeens.id },
      { given: 1, last: forChildren.id },
      { given: 1, last: heard.id },
    ]);
  });

  it("picks practice from the skill and what comes before it, and keeps the questions it was given with", async () => {
    const [before, skill] = await Promise.all([skillFixture(), skillFixture()]);
    await skillPrerequisiteFixture({ prerequisiteId: before.id, skillId: skill.id });

    const [warmUp, first] = await Promise.all([
      itemFixture({ skillId: before.id, stage: "youngTeens" }),
      itemFixture({ skillId: skill.id, stage: "youngTeens" }),
      // Written for adults, so it's never asked here.
      itemFixture({ skillId: skill.id }),
    ]);

    const { classSubjectId } = world.home;

    const practice = await asTeacher(() =>
      getPracticeToGive({ age: 11, askedItemIds: [], skillId: skill.id }),
    );

    expect(practice?.questions.map(({ itemId }) => itemId)).toStrictEqual([warmUp.id, first.id]);

    const { assignmentId } = await ready(
      give({ itemIds: [warmUp.id, first.id], kind: "practice", skillId: skill.id }),
    );

    const seen = await asAva(() => ready(askSchool(seePractice, { assignmentId })));

    expect(seen?.questions).toHaveLength(2);
    expect(JSON.stringify(seen)).not.toMatch(/isCorrect|It follows the rule/u);
    // The bank's own id would open what the rest of Zoonk says about the question.
    expect(JSON.stringify(seen)).not.toContain(first.id);

    const { workId } = await ready(asAva(() => changeSchool(startPractice, { assignmentId })));

    const assignment = await workInSchool(world.home.schoolId, ({ db }) =>
      db.query.assignments.findFirst({ where: { id: assignmentId } }).then(foundRow),
    );

    const { questions, versions } = readAssignmentContent({
      content: assignment?.content,
      kind: "practice",
    });

    // The first question right, the second wrong.
    const answers = questions.map((question, index) => ({
      answer: { selectedIndex: versions.A?.[index]?.choices.indexOf(index) ?? 0 },
      durationMs: 5000,
      questionId: question.id,
      submissionId: randomUUID(),
      workId,
    }));

    const unfinished = await ready(asAva(() => changeSchool(finishPractice, { workId })));

    expect(unfinished.finished).toBeNull();

    const verdicts = [];

    for (const sent of answers) {
      // oxlint-disable-next-line no-await-in-loop -- One after the other, as a student answers.
      const { feedback } = await ready(asAva(() => changeSchool(answerPractice, sent)));
      verdicts.push(feedback?.isCorrect);

      expect(feedback?.explanation).toBeTruthy();
    }

    expect(verdicts).toStrictEqual([true, false]);

    // Two tabs: the same question from another one hears nothing new and changes nothing.
    const [again] = answers;

    await expect(
      ready(
        asAva(() =>
          changeSchool(answerPractice, { ...(again ?? answers[0]!), submissionId: randomUUID() }),
        ),
      ),
    ).resolves.toStrictEqual({ feedback: null });

    await expect(
      ready(asAva(() => changeSchool(finishPractice, { workId }))),
    ).resolves.toStrictEqual({ finished: { right: 1, waiting: 0, wrong: 1 } });

    await expect(stateOf(assignmentId)).resolves.toMatchObject({ classSubjectId, isDone: true });
  });

  it("keeps a recording's words from a student until they've answered everything about it", async () => {
    const skill = await skillFixture();

    const items = await Promise.all(
      [1, 2].map(() => itemFixture({ skillId: skill.id, stage: "youngTeens" })),
    );

    const { assignmentId } = await ready(
      give({ itemIds: items.map(({ id }) => id), kind: "practice", skillId: skill.id }),
    );

    await inOwnSchool(({ db }) => askAboutRecording({ assignmentId, db }));
    const { workId } = await ready(asAva(() => changeSchool(startPractice, { assignmentId })));
    const see = () => asAva(() => ready(askSchool(seePractice, { assignmentId })));
    const heard = [];

    for (const { questionId } of (await see())?.questions ?? []) {
      // oxlint-disable-next-line no-await-in-loop -- One after the other, as a student answers.
      const { feedback } = await ready(
        asAva(() =>
          changeSchool(answerPractice, {
            answer: { selectedIndex: 0 },
            durationMs: 5000,
            questionId,
            submissionId: randomUUID(),
            workId,
          }),
        ),
      );

      heard.push(feedback?.transcript);
    }

    expect(heard).toStrictEqual([null, RECORDING_WORDS]);
    expect(JSON.stringify(await see())).not.toContain(RECORDING_WORDS[0]?.text);
  });

  it("answers a lesson's start sent again with the same key as the first time", async () => {
    const { assignmentId, lessonId } = world.home.given;
    const key = randomUUID();
    const start = () => changeSchool(startLesson, { assignmentId, lessonId, version: 1 }, { key });

    const first = await ready(asAva(start));
    const again = await ready(asAva(start));

    expect(toJson(again)).toStrictEqual(toJson(first));
  });

  it("sends words code can't judge to the teacher, whose verdict can be undone", async () => {
    const { assignmentId, lessonId } = world.home.given;
    const typed = world.course.first.steps.find((step) => step.kind === "typedAnswer");

    const { run } = await ready(
      asAva(() => changeSchool(startLesson, { assignmentId, lessonId, version: 1 })),
    );

    await asAva(() =>
      changeSchool(answerGivenLesson, {
        answer: { kind: "typedAnswer", text: "a fog that says maybe" },
        attemptId: randomUUID(),
        durationMs: 9000,
        stepId: typed?.id ?? "",
        workId: run.runId,
      }),
    );

    const seen = await asTeacher(() => ready(askSchool(seeToCheck, { assignmentId })));
    const [item] = seen?.items ?? [];

    expect(item).toMatchObject({ text: "a fog that says maybe", workId: run.runId });

    const say = (verdict: "right" | "waiting") =>
      ready(
        asTeacher(() =>
          changeSchool(checkAnswer, {
            answerId: item?.answer?.id ?? "",
            verdict,
            words: verdict === "right" ? "Lovely picture." : "",
            workId: run.runId,
          }),
        ),
      );

    await say("right");

    await expect(
      asTeacher(() => ready(askSchool(seeToCheck, { assignmentId }))),
    ).resolves.toMatchObject({ items: [] });

    await say("waiting");

    await expect(
      asTeacher(() => ready(askSchool(seeToCheck, { assignmentId }))),
    ).resolves.toMatchObject({ items: [{ text: "a fog that says maybe" }] });
  });
});
