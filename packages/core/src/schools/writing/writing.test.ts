import { randomUUID } from "node:crypto";
import {
  type StudentWritingSchema,
  readStudentWriting,
} from "@zoonk/ai/tasks/schools/read-student-writing";
import { checkStudentDanger } from "@zoonk/ai/tasks/schools/student-danger";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { endPlan } from "../_test-utils/plan-end";
import { recordAiExits } from "../_test-utils/record-ai-exits";
import { type SchoolWorld, makeSchoolWorld } from "../_test-utils/school-world";
import { setSettings } from "../_test-utils/set-settings";
import { ready } from "../_test-utils/test-school";
import { askSchool, changeSchool, openSchoolRecord } from "../access/run-school-capability";
import { sayAiChoice } from "../ai/family-no";
import { watchWords } from "../ai/watch-words";
import { loadReadingTexts } from "../reading/load-reading-texts";
import { listTextsFor } from "../reading/reading-texts";
import { seeAsks } from "../safety/see-asks";
import { listMyWork } from "../student/list-my-work";
import { checkWork, seeToCheck } from "../work/check-work";
import { giveWork } from "../work/give-work";
import { handIn, keepDraft, takeBackHandIn } from "../work/hand-in";
import { seeHandIn } from "../work/see-hand-in";
import { readOwedWriting } from "./read-writing";
import { listRubricPoints } from "./rubrics";
import { seeClassWriting } from "./see-class-writing";
import { seeRubrics } from "./see-rubrics";

vi.mock("@zoonk/ai/tasks/schools/read-student-writing", { spy: true });
vi.mock("@zoonk/ai/tasks/schools/student-danger", { spy: true });

const TEXT =
  "We put one plant in the light and one in a dark box for two weeks. Both plants got the same water, so the light was the only thing we changed. The plant in the light grew 6 cm. This proves plants eat light.";

const RUBRIC = [
  {
    code: null,
    criterion: "A fair test",
    description: "Says what changed and what didn’t.",
    steps: null,
  },
  { code: null, criterion: "The why", description: "Explains what the result means.", steps: null },
];

const NOTE =
  "You kept the water the same, so a reader can trust the result. What does the plant make with light?";

let world: SchoolWorld;

const setTools = (aiTools: { writing?: boolean }) => setSettings(world.home.schoolId, { aiTools });

async function give({ grade = "6", rubric = RUBRIC }: { grade?: string; rubric?: object[] } = {}) {
  await world.within((client) =>
    client
      .update(tables.enrollments)
      .set({ gradeKey: grade })
      .where(eq(tables.enrollments.id, world.home.enrollmentId))
      .returning()
      .then(foundRow),
  );

  const { assignmentId } = await ready(
    world.as("mathTeacher", () =>
      changeSchool(giveWork, {
        classSubjectId: world.home.classSubjectId,
        dueOn: null,
        enrollmentIds: [world.home.enrollmentId],
        work: {
          kind: "writing",
          prompt: "What did your two plants show?",
          rubric: rubric as typeof RUBRIC,
          title: "Lab report",
        },
      }),
    ),
  );

  const { content } = (await world.within((client) =>
    client.query.assignments.findFirst({ where: { id: assignmentId } }).then(foundRow),
  )) ?? { content: null };

  const ids = (content as { rubric: { id: string }[] }).rubric.map(({ id }) => id);
  return { assignmentId, ids };
}

/** Something to write with these to read first, as a page sends it. */
function giveWith(texts: ({ text: string; title: string } | { textId: string })[]) {
  return world.as("mathTeacher", () =>
    changeSchool(giveWork, {
      classSubjectId: world.home.classSubjectId,
      dueOn: null,
      enrollmentIds: [world.home.enrollmentId],
      work: { kind: "writing", prompt: "Write to the principal.", texts, title: "Recess" },
    }),
  );
}

const asStudent = <T>(run: () => Promise<T>) => world.as("student", run);

function send(assignmentId: string, text = TEXT, over = [""]) {
  return ready(asStudent(() => changeSchool(handIn, { assignmentId, over, text })));
}

function answerWith(read: StudentWritingSchema) {
  vi.mocked(readStudentWriting).mockResolvedValueOnce({ data: read } as Awaited<
    ReturnType<typeof readStudentWriting>
  >);
}

function goodRead([test = "", why = ""]: string[]): StudentWritingSchema {
  return {
    canRead: true,
    note: NOTE,
    points: [
      { id: test, quote: "Both plants got the same water", reason: "Same water for both" },
      { id: why, quote: "This proves plants eat light.", reason: "Light isn’t food" },
    ],
  };
}

const readFirst = (workId: string, tries = 1) =>
  readOwedWriting({ rowId: workId, schoolId: world.home.schoolId, tries });

async function seeAsTeacher(assignmentId: string) {
  const { items } = await ready(
    world.as("mathTeacher", () => askSchool(seeToCheck, { assignmentId })),
  );

  return items[0];
}

async function seeWriting(assignmentId: string) {
  const item = await seeAsTeacher(assignmentId);
  return item?.writing;
}

async function seeAsStudent(assignmentId: string) {
  return ready(asStudent(() => askSchool(seeHandIn, { assignmentId })));
}

/** Her mother's own word, from her page. */
const sayAi = (mayUse: boolean) =>
  world.as("mother", () => changeSchool(sayAiChoice, { mayUse, personId: world.home.personId }));

const countOwed = (rowId: string, kind = "readWriting") =>
  db.$count(tables.schoolDues, matching.schoolDues({ kind, rowId }));

const watch = (rowId: string, tries = 1) =>
  watchWords({ rowId, schoolId: world.home.schoolId, tries });

describe("a text a student hands in", () => {
  const exits = recordAiExits();

  /** Nothing went to a model, nothing waits to, and the teacher reads it on their own. */
  async function expectNoModel({ assignmentId, workId }: { assignmentId: string; workId: string }) {
    expect(readStudentWriting).not.toHaveBeenCalled();
    expect(checkStudentDanger).not.toHaveBeenCalled();
    expect(exits).toStrictEqual([]);
    await expect(countOwed(workId)).resolves.toBe(0);
    await expect(seeWriting(assignmentId)).resolves.toMatchObject({ firstRead: "none" });
  }

  beforeAll(async () => {
    world = await makeSchoolWorld();
  });

  beforeEach(async () => {
    vi.mocked(readStudentWriting).mockClear();
    vi.mocked(checkStudentDanger).mockClear();

    vi.mocked(checkStudentDanger).mockResolvedValue({
      data: { needsPerson: false },
    } as unknown as Awaited<ReturnType<typeof checkStudentDanger>>);

    await setTools({ writing: true });
  });

  it("is read first for the teacher, who has the last word, and reaches the student only when sent", async () => {
    const { assignmentId, ids } = await give();
    const { isToRead, workId } = await send(assignmentId);

    expect(isToRead).toBe(true);

    answerWith(goodRead(ids));
    await readFirst(workId);

    const asked = vi.mocked(readStudentWriting).mock.calls[0]?.[0];

    expect(asked).toMatchObject({ age: 11, before: null, text: TEXT });
    expect(JSON.stringify(asked)).not.toMatch(/Ava|Moss/u);

    const seen = await seeAsTeacher(assignmentId);

    expect(seen?.writing).toMatchObject({
      firstRead: "ready",
      note: NOTE,
      points: [
        { id: ids[0], level: null, reason: "Same water for both" },
        { id: ids[1], level: null, span: { end: TEXT.length, start: TEXT.indexOf("This proves") } },
      ],
    });

    await expect(seeAsStudent(assignmentId)).resolves.toMatchObject({
      reply: null,
      state: "handedIn",
    });

    const points = [
      { id: ids[0] ?? "", level: 4, reason: "Same water for both", span: { end: 97, start: 67 } },
      { id: ids[1] ?? "", level: 3, reason: "Say what the plant makes with light", span: null },
    ];

    await ready(
      world.as("mathTeacher", () =>
        changeSchool(checkWork, {
          points,
          result: "again",
          words: "Tell me what the plant makes.",
          workId,
        }),
      ),
    );

    // What was suggested stays beside what the teacher decided.
    const work = await world.within((client) =>
      client.query.works.findFirst({ where: { id: workId } }).then(foundRow),
    );

    expect(work?.decision).toMatchObject({ again: true, points });
    expect(work?.firstRead).toMatchObject({ points: [{ id: ids[0] }, { id: ids[1] }] });
    expect(JSON.stringify(work?.firstRead)).not.toMatch(/water|light|food/u);

    const answered = await seeAsStudent(assignmentId);

    expect(answered.reply).toMatchObject({
      again: true,
      points: [
        { criterion: "A fair test", level: 4 },
        { criterion: "The why", level: 3, reason: "Say what the plant makes with light" },
      ],
      text: TEXT,
      words: "Tell me what the plant makes.",
    });

    // The next version is read knowing what the teacher asked for.
    const again = await send(assignmentId, `${TEXT} It makes sugar.`);
    answerWith(goodRead(ids));
    await readFirst(again.workId);

    expect(vi.mocked(readStudentWriting).mock.lastCall?.[0].before).toStrictEqual({
      teacherSaid: "Tell me what the plant makes.",
      text: TEXT,
    });

    await expect(seeWriting(assignmentId)).resolves.toMatchObject({
      earlier: [{ reply: "Tell me what the plant makes.", text: TEXT }],
    });
  });

  it("offers a teacher's own points again for the next one", async () => {
    await give();
    const { classSubjectId } = world.home;

    const { own } = await ready(
      world.as("mathTeacher", () => askSchool(seeRubrics, { classSubjectId })),
    );

    expect(own).toStrictEqual({
      points: RUBRIC.map((point) => ({ ...point, key: null })),
      title: "Lab report",
    });
  });

  it("comes with what to read first, whose author's words are ours to say and never the page's", async () => {
    await loadReadingTexts();
    const texts = await listTextsFor({ age: 11, languages: ["en"] });
    const fable = texts.find(({ author }) => author === "Aesop");

    const own = { text: "Two classes tried it.", title: "What they tried" };

    const { assignmentId } = await ready(giveWith([own, { textId: fable?.id ?? "" }]));

    const seen = await ready(asStudent(() => askSchool(seeHandIn, { assignmentId })));

    expect(seen.texts).toStrictEqual([
      { ...own, author: null, source: null },
      { author: "Aesop", source: fable?.source, text: fable?.text, title: fable?.title },
    ]);

    await expect(giveWith([{ textId: randomUUID() }])).resolves.toMatchObject({
      reason: "notThere",
      status: "refused",
    });
  });

  it("gives a child two things and no levels", async () => {
    const { assignmentId, ids } = await give({ grade: "3" });
    const { workId } = await send(assignmentId);

    await ready(
      world.as("mathTeacher", () =>
        changeSchool(checkWork, {
          points: ids.map((id, index) => ({
            id,
            level: 4 - index,
            reason: `Why ${index}`,
            span: null,
          })),
          result: "done",
          words: "",
          workId,
        }),
      ),
    );

    const seen = await seeAsStudent(assignmentId);

    expect(seen.reply?.points).toMatchObject([
      { level: null, reason: "Why 0" },
      { level: null, reason: "Why 1" },
    ]);

    // Sent with no note at all, it still shows on their day.
    const mine = await ready(asStudent(() => askSchool(listMyWork, {})));

    expect(mine.work.find(({ id }) => id === assignmentId)?.repliedAt).not.toBeNull();
  });

  it("goes out graded on every point, or only written about, and a child gets all of what was written", async () => {
    const { assignmentId, ids } = await give({
      grade: "3",
      rubric: [...RUBRIC, { code: null, criterion: "Spelling", description: "", steps: null }],
    });

    const { workId } = await send(assignmentId);
    const written = ids.map((id, index) => ({ id, reason: `Why ${index}`, span: null }));

    const check = (levels: (number | null)[]) =>
      world.as("mathTeacher", () =>
        changeSchool(checkWork, {
          points: written.map((point, index) => ({ ...point, level: levels[index] ?? null })),
          result: "done",
          words: "",
          workId,
        }),
      );

    await expect(check([4, null, 2])).resolves.toMatchObject({
      reason: "pointsMissing",
      status: "refused",
    });

    await ready(check([]));

    const seen = await seeAsStudent(assignmentId);

    expect(seen.reply?.points).toMatchObject([
      { level: null, reason: "Why 0" },
      { level: null, reason: "Why 1" },
      { level: null, reason: "Why 2" },
    ]);
  });

  it("says to read it yourself when a passage isn't in the text, or the model can't tell", async () => {
    const { assignmentId, ids } = await give();
    const { workId } = await send(assignmentId);
    const made = goodRead(ids);

    answerWith({
      ...made,
      points: made.points.map((one) => ({ ...one, quote: "Plants need love" })),
    });

    await readFirst(workId);

    await expect(seeWriting(assignmentId)).resolves.toMatchObject({
      firstRead: "unsure",
      note: "",
      points: [{ level: null }, { level: null }],
    });
  });

  it("spends nothing on a text too short to say anything about", async () => {
    const { assignmentId } = await give();
    const { workId } = await send(assignmentId, "The light one grew more.");
    await readFirst(workId);

    expect(readStudentWriting).not.toHaveBeenCalled();
    await expect(seeWriting(assignmentId)).resolves.toMatchObject({ firstRead: "unsure" });
  });

  it("asks no model with the tool off, or for a family that said no after it was handed in", async () => {
    await setTools({});
    const off = await give();
    const sent = await send(off.assignmentId);

    expect(sent.isToRead).toBe(false);
    await expect(countOwed(sent.workId)).resolves.toBe(0);
    await expect(seeWriting(off.assignmentId)).resolves.toMatchObject({ firstRead: "none" });

    await setTools({ writing: true });
    const { assignmentId } = await give();
    const { workId } = await send(assignmentId);

    await ready(sayAi(false));

    await readFirst(workId);
    await ready(sayAi(true));

    await expectNoModel({ assignmentId, workId });
  });

  it("keeps nothing of a reading that a family's no came in the middle of", async () => {
    const { assignmentId, ids } = await give();
    const { workId } = await send(assignmentId);

    vi.mocked(readStudentWriting).mockImplementationOnce(async () => {
      await ready(sayAi(false));
      return { data: goodRead(ids) } as Awaited<ReturnType<typeof readStudentWriting>>;
    });

    await readFirst(workId);
    await ready(sayAi(true));

    await expect(countOwed(workId)).resolves.toBe(0);
    await expect(seeWriting(assignmentId)).resolves.toMatchObject({ firstRead: "none" });
  });

  it("keeps nothing about words that were taken back while they were read", async () => {
    const { assignmentId, ids } = await give();
    const { workId } = await send(assignmentId);

    vi.mocked(readStudentWriting).mockImplementationOnce(async () => {
      await ready(asStudent(() => changeSchool(takeBackHandIn, { workId })));
      await send(assignmentId, `${TEXT} And one more thing.`);
      return { data: goodRead(ids) } as Awaited<ReturnType<typeof readStudentWriting>>;
    });

    await readFirst(workId);

    await expect(seeWriting(assignmentId)).resolves.toMatchObject({ firstRead: "none" });
    await expect(countOwed(workId)).resolves.toBe(1);
  });

  it("throws nothing a student wrote, and lets the teacher read alone after a few tries", async () => {
    const { assignmentId } = await give();
    const { workId } = await send(assignmentId);

    vi.mocked(readStudentWriting).mockRejectedValueOnce(
      Object.assign(new Error("Bad gateway"), { requestBodyValues: { prompt: TEXT } }),
    );

    const failed = await readFirst(workId).catch((error: unknown) => error);

    expect(failed).toBeInstanceOf(Error);
    expect(JSON.stringify(failed, Object.getOwnPropertyNames(failed))).not.toContain("plant");
    await expect(countOwed(workId)).resolves.toBe(1);

    await readFirst(workId, 4);

    await expect(countOwed(workId)).resolves.toBe(0);
    await expect(seeWriting(assignmentId)).resolves.toMatchObject({ firstRead: "none" });
  });

  it("tells the people the school named when the words sound like someone who needs a person", async () => {
    const { assignmentId, ids } = await give();
    const flagged = `${TEXT} Nobody would notice if I was gone.`;
    const { workId } = await send(assignmentId, flagged);
    answerWith(goodRead(ids));

    vi.mocked(checkStudentDanger).mockResolvedValueOnce({
      data: { needsPerson: true },
    } as unknown as Awaited<ReturnType<typeof checkStudentDanger>>);

    await Promise.all([readFirst(workId), watch(workId)]);

    const readAsPrincipal = () =>
      world.as("principal", () => openSchoolRecord(seeAsks, { schoolId: world.home.schoolId }));

    const asks = [{ personId: world.home.personId, why: "wroteSomething", words: [flagged] }];

    await expect(readAsPrincipal()).resolves.toMatchObject({ data: { asks } });
    // Their teacher reads the text like any other, and nothing on it says so.
    expect(JSON.stringify(await seeAsTeacher(assignmentId))).not.toMatch(
      /needsPerson|wroteSomething/u,
    );

    // The student takes it back and takes the sentence out, before anyone read it or after.
    await ready(asStudent(() => changeSchool(takeBackHandIn, { workId })));

    await ready(
      asStudent(() => changeSchool(keepDraft, { assignmentId, over: [flagged], text: TEXT })),
    );

    await expect(readAsPrincipal()).resolves.toMatchObject({ data: { asks } });

    // Nothing on their side says anyone read it.
    expect(JSON.stringify(await seeAsStudent(assignmentId))).not.toMatch(/concern|notice|wrote/iu);
  });

  it("goes to a model with nobody's name in it, and comes back about the student's own words", async () => {
    const { assignmentId, ids } = await give();
    const signed = `${TEXT} ben ITO held the ruler and Ms. Duarte wrote it down. My brother theo and Carl Yoon helped, from 1939-1945.\n\nBy Ava Moss, class 6A`;
    const { workId } = await send(assignmentId, signed);

    await ready(
      world.as("mathTeacher", () =>
        changeSchool(checkWork, {
          result: "again",
          words: "Ava, tell me what the plant makes.",
          workId,
        }),
      ),
    );

    // Another child of the same mother, in another class.
    await world.within(async (client) => {
      const { adultId } = foundRow(
        await client.query.guardians.findFirst({
          where: { childId: world.home.personId, relation: "mother" },
        }),
      );

      const brother = foundRow(
        await client
          .insert(tables.schoolPeople)
          .values({ familyName: "Reed", givenName: "Theo", searchName: "theo reed" })
          .returning(),
      );

      await client
        .insert(tables.guardians)
        .values({ adultId, childId: brother.id, relation: "mother" });
    });

    const again = await send(assignmentId, signed);

    vi.mocked(readStudentWriting).mockImplementationOnce(async ({ text }) => {
      const quote = /[^.]+ held the ruler/u.exec(text)?.[0].trim() ?? "";
      const [test, why] = goodRead(ids).points;

      return {
        data: {
          canRead: true,
          note: NOTE,
          points: [
            { ...test, quote, reason: `${quote.split(" ")[0]} measured` },
            { ...why, quote: /By .+/u.exec(text)?.[0] ?? "" },
          ],
        },
      } as Awaited<ReturnType<typeof readStudentWriting>>;
    });

    await readFirst(again.workId);
    await watch(again.workId);

    const sent = [
      vi.mocked(readStudentWriting).mock.calls,
      vi.mocked(checkStudentDanger).mock.calls,
    ].map((calls) => JSON.stringify(calls));

    expect(sent[0]).toContain("tell me what the plant makes");

    for (const one of sent) {
      expect(one).toContain("held the ruler");
      expect(one).not.toMatch(/\b(?:ava|ben|carl|duarte|ito|moss|theo|yoon)\b/iu);
      expect(one).toContain("1939-1945");
    }

    const start = signed.indexOf("ben ITO");

    await expect(seeWriting(assignmentId)).resolves.toMatchObject({
      firstRead: "ready",
      points: [
        { reason: "ben measured", span: { end: start + "ben ITO held the ruler".length, start } },
        { span: { end: signed.length, start: signed.indexOf("By Ava") } },
      ],
    });
  });

  it("asks no model once the plan is over, for a text that was already waiting", async () => {
    const { assignmentId } = await give();
    const { workId } = await send(assignmentId);
    await endPlan([world.townId], 31);

    await Promise.all([readFirst(workId), watch(workId)]);
    await endPlan([world.townId], -200);

    await expectNoModel({ assignmentId, workId });

    await expect(countOwed(workId, "watchWords")).resolves.toBe(0);
  });

  it("looks for danger again when it couldn't, and in the end asks the teacher to read it themselves", async () => {
    const { assignmentId, ids } = await give();
    const { workId } = await send(assignmentId);
    answerWith(goodRead(ids));
    await readFirst(workId);

    vi.mocked(checkStudentDanger).mockRejectedValue(new Error("Bad gateway"));
    await watch(workId);

    await expect(countOwed(workId, "watchWords")).resolves.toBe(1);
    await expect(seeWriting(assignmentId)).resolves.toMatchObject({ firstRead: "ready" });

    await watch(workId, 5);

    await expect(countOwed(workId, "watchWords")).resolves.toBe(0);

    await expect(seeWriting(assignmentId)).resolves.toMatchObject({
      firstRead: "unsure",
      note: "",
      points: [{ level: null }, { level: null }],
    });
  });

  it("still owes a look at words handed in again while the last ones were looked at", async () => {
    const { assignmentId } = await give();
    const { workId } = await send(assignmentId);

    vi.mocked(checkStudentDanger).mockImplementationOnce(async () => {
      await ready(asStudent(() => changeSchool(takeBackHandIn, { workId })));
      await send(assignmentId, `${TEXT} Nobody would notice if I was gone.`);

      return { data: { needsPerson: false } } as unknown as Awaited<
        ReturnType<typeof checkStudentDanger>
      >;
    });

    await watch(workId);

    await expect(countOwed(workId, "watchWords")).resolves.toBe(1);

    await watch(workId);

    expect(vi.mocked(checkStudentDanger).mock.lastCall?.[0].words).toContain("Nobody would notice");
    await expect(countOwed(workId, "watchWords")).resolves.toBe(0);
  });

  it("keeps a text with its teacher when the first read ends after nobody could look for danger", async () => {
    const { assignmentId, ids } = await give();
    const { workId } = await send(assignmentId);
    vi.mocked(checkStudentDanger).mockRejectedValue(new Error("Bad gateway"));

    vi.mocked(readStudentWriting).mockImplementationOnce(async () => {
      await watch(workId, 5);
      return { data: goodRead(ids) } as Awaited<ReturnType<typeof readStudentWriting>>;
    });

    await readFirst(workId);

    await expect(countOwed(workId)).resolves.toBe(0);
    await expect(seeWriting(assignmentId)).resolves.toMatchObject({ firstRead: "unsure" });
  });

  it("shows when a long piece was pasted, and says no more", async () => {
    const { assignmentId } = await give();

    await ready(
      asStudent(() =>
        changeSchool(keepDraft, { assignmentId, over: [""], pasted: true, text: TEXT }),
      ),
    );

    await ready(
      asStudent(() =>
        changeSchool(keepDraft, { assignmentId, over: [TEXT], pasted: true, text: `${TEXT} Ok.` }),
      ),
    );

    await send(assignmentId, TEXT, [`${TEXT} Ok.`]);

    await expect(seeWriting(assignmentId)).resolves.toMatchObject({
      pastedAt: [expect.any(String)],
    });
  });

  it("refuses points of another rubric, and a passage past the end", async () => {
    const { assignmentId, ids } = await give();
    const { workId } = await send(assignmentId);
    const point = { id: ids[0] ?? "", level: 2, reason: "", span: null };

    for (const wrong of [
      { ...point, id: randomUUID() },
      { ...point, span: { end: TEXT.length + 1, start: 0 } },
    ]) {
      // oxlint-disable-next-line no-await-in-loop -- One after the other, on the same work.
      const answer = await world.as("mathTeacher", () =>
        changeSchool(checkWork, { points: [wrong], result: "done", words: "", workId }),
      );

      expect(answer).toMatchObject({ reason: "notItsRubric", status: "refused" });
    }
  });

  it("says who moved up since their text before, by our own points alone", async () => {
    const points = listRubricPoints({ age: 11, kind: "report" }).map(
      ({ criterion, description, key, steps }) => ({
        code: null,
        criterion: criterion.en ?? "",
        description: description.en ?? "",
        key,
        steps: steps.map((step) => step.en ?? ""),
      }),
    );

    // The first in the teacher's own words, though a page still sends our key with it.
    const [first, ...others] = points.map((point, index) =>
      index === 0 ? { ...point, description: "Has every number we measured.", steps: null } : point,
    );

    const write = async (level: number) => {
      const { assignmentId, ids } = await give({ rubric: [first ?? {}, ...others] });
      const { workId } = await send(assignmentId);

      await ready(
        world.as("mathTeacher", () =>
          changeSchool(checkWork, {
            points: ids.map((id) => ({ id, level, reason: "", span: null })),
            result: "done",
            words: "",
            workId,
          }),
        ),
      );

      return ready(world.as("mathTeacher", () => askSchool(seeClassWriting, { assignmentId })));
    };

    const { personId } = world.home;
    const before = await write(2);

    expect(before.texts).toBe(1);
    expect(before.points.flatMap(({ upIds }) => upIds)).toStrictEqual([]);

    const after = await write(3);

    expect(after.points.map(({ upIds }) => upIds)).toStrictEqual([
      [],
      [personId],
      [personId],
      [personId],
    ]);

    expect(after.points[1]?.levels.map(({ personIds }) => personIds)).toStrictEqual([
      [],
      [],
      [personId],
      [],
    ]);
  });
});
