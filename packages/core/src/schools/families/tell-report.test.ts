import { type translateSchoolMessage } from "@zoonk/ai/tasks/schools/translate-school-message";
import { eq, foundRow, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeOneSchool } from "../_test-utils/one-school";
import { signInToSchool } from "../_test-utils/sign-in";
import { type OneSchool, writeColumns } from "../_test-utils/term-marks";
import { askByLink } from "../access/run-by-link";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { closeTerm, shareTerm, takeBackTerm } from "../marks/close-term";
import { saveComment } from "../marks/reports";
import { seeSharedMarks } from "../marks/shared-marks";
import { type FakeChannel, makeFakeChannel } from "../messages/_test-utils/fake-channel";
import { runSchoolWork } from "../messages/_test-utils/run-school-work";
import { seeMessage } from "../messages/see-message";
import { readDeliveryLink } from "../sessions/delivery-link";
import { seeReportWords } from "./see-report";
import { REPORT_WORK, tellReport } from "./tell-report";

const channels = vi.hoisted(() => ({ open: new Map() }));

vi.mock("../messages/channels/open-channels", () => ({ openChannels: () => channels.open }));

const ai = vi.hoisted(() => ({ translate: vi.fn() }));

vi.mock("@zoonk/ai/tasks/schools/translate-school-message", () => ({
  translateSchoolMessage: ai.translate,
}));

const AVA = ["Ava", "Moss"] as const;
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

const wait = (ms: number) => vi.setSystemTime(Date.now() + ms);

async function ready(answer: Promise<{ status: string }>) {
  const result = await answer;

  expect(result.status).toBe("ready");
}

describe("a child's report", { timeout: 60_000 }, () => {
  let school: OneSchool;
  let mail: FakeChannel;
  let mother: Awaited<ReturnType<typeof userFixture>>;

  const work = () => runSchoolWork(school.schoolId);

  /** What a teacher does at the end of a term, up to sharing it. */
  async function share(subject: string, comment: string) {
    const place = { classSubjectId: school.subjectId("6A", subject), termKey: "1" };
    await school.signIn();
    await writeColumns(school, [{ className: "6A", marks: [[AVA, 80]], subject, termKey: "1" }]);

    await ready(
      changeSchool(saveComment, {
        ...place,
        enrollmentId: school.enrollmentId(AVA),
        text: comment,
      }),
    );

    await ready(changeSchool(closeTerm, place));
    await ready(changeSchool(shareTerm, place));
    return place;
  }

  const readWords = async () => {
    await signInToSchool(mother);
    const seen = await askSchool(seeReportWords, { personId: school.personId(AVA) });
    return seen.status === "ready" ? seen.data : seen.status;
  };

  const letSee = (maySee: boolean) =>
    school.within((db) =>
      db
        .update(tables.guardians)
        .set({ maySee })
        .where(eq(tables.guardians.adultId, school.personId(["Maya", "Moss"]))),
    );

  beforeEach(async () => {
    vi.useFakeTimers({ now: new Date("2027-01-28T18:00:00Z"), toFake: ["Date"] });
    mother = await userFixture({ name: "Maya Moss" });
    mail = makeFakeChannel("email");
    channels.open = new Map([["email", mail.channel]]);

    ai.translate
      .mockReset()
      .mockImplementation(async (asked: Parameters<typeof translateSchoolMessage>[0]) => ({
        data: {
          options: asked.options.map((words) => `[${asked.to}] ${words}`),
          words: asked.words && `[${asked.to}] ${asked.words}`,
        },
      }));

    school = await makeOneSchool({
      classes: [{ grade: "6", name: "6A", students: [AVA], subjects: ["math", "science"] }],
      families: [
        {
          children: [{ maySee: true, name: AVA }],
          email: mother.email,
          name: ["Maya", "Moss"],
          relation: "mother",
        },
        {
          // The school tells him about absences, and he may not see how she's doing.
          children: [{ maySee: false, name: AVA }],
          email: "father@example.com",
          name: ["Frank", "Moss"],
          relation: "father",
        },
      ],
      place: "US-OR",
      timeZone: "America/Los_Angeles",
    });

    await school.within(async (db) => {
      await db.update(tables.contacts).set({ language: "es" });
      await db.update(tables.guardians).set({ getsMessages: true });
    });
  }, 60_000);

  afterEach(() => {
    vi.useRealTimers();
  });

  it("goes once with every subject in it, in the family's language, naming nobody to a model", async () => {
    await share("math", "Ava compares fractions with ease.");
    wait(DAY);
    await work();

    // Science isn't there yet.
    expect(mail.sent).toStrictEqual([]);

    await share("science", "Next, Ava will measure how plants grow.");
    wait(2 * DAY);
    await work();
    await work();

    expect(mail.sent).toHaveLength(1);
    expect(mail.to(mother.email.toLowerCase())).toHaveLength(1);
    expect(mail.sent[0]?.title).toContain("Ava");

    const sentToModels = JSON.stringify(ai.translate.mock.calls);

    expect(sentToModels).not.toContain("Ava");

    // The link she got shows nothing the moment she may no longer see her, though she still gets notices.
    const [sent] = mail.sent;
    const link = sent?.url.slice(sent.url.indexOf("#") + 1) ?? "";
    const deliveryId = readDeliveryLink(link, new Date())?.deliveryId ?? "";
    const open = () => askByLink(link, seeMessage, { deliveryId });

    await expect(open()).resolves.toMatchObject({ data: { lines: { length: 2 } } });

    await letSee(false);

    await expect(open()).resolves.toMatchObject({ status: "notFound" });

    await letSee(true);

    await expect(readWords()).resolves.toMatchObject([
      {
        lines: [
          { subjectKey: "math", words: "[es] Ava compares fractions with ease." },
          { subjectKey: "science", words: "[es] Next, Ava will measure how plants grow." },
        ],
        termKey: "1",
        writtenIn: "es",
      },
    ]);
  });

  it("shows the marks of a group beside her class, which the family hears about too", async () => {
    const group = await makeOneSchool({
      classes: [
        { grade: "6", name: "6A", students: [AVA], subjects: ["math"] },
        { grade: "6", name: "Group B", students: [], subjects: ["math"] },
      ],
      families: [
        {
          children: [{ maySee: true, name: AVA }],
          email: mother.email,
          name: ["Maya", "Moss"],
          relation: "mother",
        },
      ],
      place: "US-OR",
      timeZone: "America/Los_Angeles",
    });

    const place = { classSubjectId: group.subjectId("Group B", "math"), termKey: "1" };

    const [columnId = ""] = await writeColumns(group, [
      { className: "Group B", marks: [], subject: "math", termKey: "1" },
    ]);

    await group.within(async (db) => {
      const classId = group.classId("Group B");

      const { id: enrollmentId } = await db
        .insert(tables.enrollments)
        .values({
          classId,
          gradeKey: "6",
          kind: "extra",
          personId: group.personId(AVA),
          startsOn: new Date("2026-09-01"),
        })
        .returning()
        .then(foundRow);

      await db.insert(tables.marks).values({ classId, columnId, enrollmentId, number: 80 });
    });

    await ready(changeSchool(closeTerm, place));
    await ready(changeSchool(shareTerm, place));
    wait(2 * DAY);
    await signInToSchool(mother);

    await expect(
      askSchool(seeSharedMarks, { personId: group.personId(AVA) }),
    ).resolves.toMatchObject({
      data: {
        paper: { className: "6A" },
        terms: [{ subjects: [{ name: { en: "Mathematics · Group B" }, value: 80 }] }],
      },
    });
  });

  it("waits three days for the rest, then adds what comes later without a second message", async () => {
    await share("math", "Ava compares fractions with ease.");
    wait(DAY);
    await work();
    wait(DAY);
    await work();
    wait(2 * DAY);
    await work();

    expect(mail.sent).toHaveLength(1);

    await share("science", "Next, Ava will measure how plants grow.");
    wait(DAY);
    await work();
    wait(DAY);
    await work();

    expect(mail.sent).toHaveLength(1);

    const [term] = (await readWords()) as { lines: unknown[] }[];

    expect(term?.lines).toHaveLength(2);
  });

  it("tells nobody about a term taken back, or whose adult may not see the child anymore", async () => {
    const math = await share("math", "Ava compares fractions with ease.");
    const science = await share("science", "Next, Ava will measure how plants grow.");
    await ready(changeSchool(takeBackTerm, math));
    await ready(changeSchool(takeBackTerm, science));
    wait(4 * DAY);
    await work();

    expect(mail.sent).toStrictEqual([]);

    await ready(changeSchool(shareTerm, math));
    await ready(changeSchool(shareTerm, science));

    await school.within((db) =>
      db.update(tables.guardians).set({ getsMessages: false, maySee: false }),
    );

    wait(2 * DAY);
    await work();

    expect(mail.sent).toStrictEqual([]);

    await expect(readWords()).resolves.toBe("notFound");
  });

  it("goes once when two sweeps take it together, and in the teacher's words when nobody can translate it", async () => {
    ai.translate.mockRejectedValue(new Error("No model"));
    await share("science", "Next, Ava will measure how plants grow.");
    await share("math", "Ava compares fractions with ease.");
    wait(DAY);

    const [due] = await school.within((db) =>
      db.query.schoolDues.findMany({ where: { kind: REPORT_WORK } }),
    );

    const row = { rowId: due?.rowId ?? "", schoolId: school.schoolId };
    await Promise.all([tellReport(row), tellReport(row)]);

    for (const _ of [1, 2, 3, 4]) {
      // oxlint-disable-next-line no-await-in-loop -- One look after another.
      await work();
      wait(HOUR);
    }

    expect(mail.sent).toHaveLength(1);

    await expect(readWords()).resolves.toMatchObject([
      { lines: [{ words: "Ava compares fractions with ease." }, {}], writtenIn: "en" },
    ]);
  });
});
