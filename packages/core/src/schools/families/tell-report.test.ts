import { type translateSchoolMessage } from "@zoonk/ai/tasks/schools/translate-school-message";
import { type writeHomeIdea } from "@zoonk/ai/tasks/schools/write-home-idea";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeOneSchool } from "../_test-utils/one-school";
import { signInToSchool } from "../_test-utils/sign-in";
import { type OneSchool, writeColumns } from "../_test-utils/term-marks";
import { askByLink } from "../access/run-by-link";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { closeTerm, shareTerm, takeBackTerm } from "../marks/close-term";
import { saveComment } from "../marks/reports";
import { type FakeChannel, makeFakeChannel } from "../messages/_test-utils/fake-channel";
import { runSchoolWork } from "../messages/_test-utils/run-school-work";
import { seeMessage } from "../messages/see-message";
import { readDeliveryLink } from "../sessions/delivery-link";
import { toJson } from "../work/to-json";
import { seeReportWords } from "./see-report";

const channels = vi.hoisted(() => ({ open: new Map() }));

vi.mock("../messages/channels/open-channels", () => ({ openChannels: () => channels.open }));

const ai = vi.hoisted(() => ({ think: vi.fn(), translate: vi.fn() }));

vi.mock("@zoonk/ai/tasks/schools/write-home-idea", () => ({ writeHomeIdea: ai.think }));
vi.mock("@zoonk/ai/tasks/schools/translate-school-message", () => ({
  translateSchoolMessage: ai.translate,
}));

const AVA = ["Ava", "Moss"] as const;
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

describe("a child's report", { timeout: 60_000 }, () => {
  let school: OneSchool;
  let mail: FakeChannel;
  let mother: Awaited<ReturnType<typeof userFixture>>;

  const wait = (ms: number) => vi.setSystemTime(Date.now() + ms);
  const work = () => runSchoolWork(school.schoolId);

  async function ready(answer: Promise<{ status: string }>) {
    const result = await answer;
    expect(result.status).toBe("ready");
  }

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

  beforeEach(async () => {
    vi.useFakeTimers({ now: new Date("2027-01-28T18:00:00Z"), toFake: ["Date"] });
    mother = await userFixture({ name: "Maya Moss" });
    mail = makeFakeChannel("email");
    channels.open = new Map([["email", mail.channel]]);

    ai.think
      .mockReset()
      .mockImplementation(async (asked: Parameters<typeof writeHomeIdea>[0]) => ({
        data: { idea: `Tonight, cut an orange in quarters. (${asked.comments.length})` },
      }));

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
      const settings = toJson({ aiTools: { comments: true } });
      await db.school.update({ data: { settings }, where: { id: school.schoolId } });
      await db.contact.updateMany({ data: { language: "es" } });
      await db.guardian.updateMany({ data: { getsMessages: true } });
    });
  });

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
    expect(mail.sent[0]?.words).toBe("[es] Tonight, cut an orange in quarters. (2)");
    expect(mail.sent[0]?.title).toContain("Ava");

    const sentToModels = JSON.stringify([ai.think.mock.calls, ai.translate.mock.calls]);

    expect(sentToModels).not.toContain("Ava");
    expect(ai.think).toHaveBeenCalledOnce();

    // The link she got shows nothing the moment she may no longer see her, though she still gets notices.
    const [sent] = mail.sent;
    const link = sent?.url.slice(sent.url.indexOf("#") + 1) ?? "";
    const deliveryId = readDeliveryLink(link, new Date())?.deliveryId ?? "";
    const open = () => askByLink(link, seeMessage, { deliveryId });
    const letSee = (maySee: boolean) =>
      school.within((db) =>
        db.guardian.updateMany({
          data: { maySee },
          where: { adultId: school.personId(["Maya", "Moss"]) },
        }),
      );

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
      db.guardian.updateMany({ data: { getsMessages: false, maySee: false } }),
    );

    wait(2 * DAY);
    await work();

    expect(mail.sent).toStrictEqual([]);

    await expect(readWords()).resolves.toBe("notFound");
  });

  it("goes without an idea for home when a model can't answer, and once however often it's tried", async () => {
    ai.think.mockRejectedValue(new Error("No model"));
    await share("math", "Ava compares fractions with ease.");
    await share("science", "Next, Ava will measure how plants grow.");
    wait(DAY);

    const runs = [];

    for (const _ of [1, 2, 3, 4]) {
      // oxlint-disable-next-line no-await-in-loop -- One minute after another.
      runs.push(await work());
      wait(HOUR);
    }

    expect(runs.map(({ died }) => died.length)).toStrictEqual([1, 1, 0, 0]);
    expect(mail.sent).toHaveLength(1);
    expect(mail.sent[0]?.words).toBe("");
  });
});
