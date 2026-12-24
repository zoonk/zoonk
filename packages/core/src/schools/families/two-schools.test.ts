import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeOneSchool } from "../_test-utils/one-school";
import { type Account, signInToSchool } from "../_test-utils/sign-in";
import { TELL_WORK } from "../absences/tell-absence";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { oweSchoolWork } from "../due/school-due";
import { type FakeChannel, makeFakeChannel } from "../messages/_test-utils/fake-channel";
import { runSchoolWork } from "../messages/_test-utils/run-school-work";
import { answerMessage } from "../messages/answer-message";
import { listChildren, listQuestions } from "./list-children";

const channels = vi.hoisted(() => ({ open: new Map() }));

vi.mock("../messages/channels/open-channels", () => ({ openChannels: () => channels.open }));

const TODAY = new Date("2026-09-08");

type School = Awaited<ReturnType<typeof makeOneSchool>>;

describe("a mother with a child in each of two schools", { timeout: 60_000 }, () => {
  let mother: Account;
  let mail: FakeChannel;
  let river: School;
  let hill: School;

  const makeWith = (name: string, child: readonly [string, string]) =>
    makeOneSchool({
      classes: [{ grade: "6", name: "6A", students: [child], subjects: ["math"] }],
      families: [
        {
          children: [{ maySee: true, name: child }],
          email: mother.email,
          name: ["Rosa", "Reis"],
          relation: "mother",
        },
      ],
      name,
    });

  const markAway = (school: School, child: readonly [string, string]) =>
    school.within(async (db) => {
      const { id } = await db.absence.create({
        data: { endsOn: TODAY, personId: school.personId(child), startsOn: TODAY, state: "asked" },
      });

      await oweSchoolWork(db, { dueAt: new Date(), kind: TELL_WORK, rowId: id });
    });

  const readQuestions = async () => {
    const seen = await askSchool(listQuestions, {});
    return seen.status === "ready" ? seen.data : [];
  };

  beforeEach(async () => {
    vi.useFakeTimers({ now: new Date("2026-09-08T15:00:00Z"), toFake: ["Date"] });
    mail = makeFakeChannel("email");
    channels.open = new Map([["email", mail.channel]]);
    mother = await userFixture({ name: "Rosa Reis" });
    river = await makeWith("River School", ["Ana", "Reis"]);
    hill = await makeWith("Hill School", ["Leo", "Reis"]);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("hears from each about its own, answers each, and neither school learns of the other", async () => {
    await markAway(river, ["Ana", "Reis"]);
    await markAway(hill, ["Leo", "Reis"]);
    await runSchoolWork(river.schoolId);
    await runSchoolWork(hill.schoolId);

    expect(mail.sent.map(({ school, title }) => ({ school, title }))).toStrictEqual([
      { school: "River School", title: expect.stringContaining("Ana") },
      { school: "Hill School", title: expect.stringContaining("Leo") },
    ]);

    await signInToSchool(mother);

    const children = await askSchool(listChildren, {});
    const names = children.status === "ready" ? children.data.map(({ name }) => name) : [];

    expect(names.toSorted()).toStrictEqual(["Ana", "Leo"]);

    const questions = await readQuestions();
    const ofRiver = questions.find(({ schoolId }) => schoolId === river.schoolId);

    expect(questions).toHaveLength(2);

    await expect(
      changeSchool(answerMessage, {
        choice: "sick",
        deliveryId: ofRiver?.deliveryId ?? "",
        words: null,
      }),
    ).resolves.toMatchObject({ status: "ready" });

    await expect(readQuestions()).resolves.toMatchObject([{ schoolId: hill.schoolId }]);

    const states = await Promise.all(
      [river, hill].map((school) =>
        school.within((db) => db.absence.findFirstOrThrow({ select: { state: true } })),
      ),
    );

    expect(states).toStrictEqual([{ state: "explained" }, { state: "asked" }]);
  });
});
