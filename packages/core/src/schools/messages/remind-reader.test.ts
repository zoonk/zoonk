import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeOneSchool } from "../_test-utils/one-school";
import { type Account, asAccount } from "../_test-utils/sign-in";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { seeFamiliesWaiting } from "../today/see-families-waiting";
import { runSchoolWork } from "./_test-utils/run-school-work";
import { openMessage } from "./open-message";
import { remindReader } from "./remind-reader";
import { writeToTeacher } from "./write-to-teacher";

vi.mock("./channels/open-channels", () => ({ openChannels: () => new Map() }));

const ANA = ["Ana", "Reis"] as const;
/** The database's own clock says when each was written, so days go by from the real one. */
const inDays = (days: number) => new Date(Date.now() + days * 86_400_000);

describe("reminding whoever a family wrote to", { timeout: 60_000 }, () => {
  let school: Awaited<ReturnType<typeof makeOneSchool>>;
  let people: { dana: Account; ida: Account; rosa: Account };

  const readWaiting = async () => {
    const seen = await asAccount(people.dana, () =>
      askSchool(seeFamiliesWaiting, { schoolId: school.schoolId }),
    );

    if (seen.status !== "ready") {
      throw new Error(`Expected who waits, got ${seen.status}`);
    }

    return seen.data.waiting;
  };

  const remind = (deliveryId: string) =>
    asAccount(people.dana, () =>
      changeSchool(remindReader, { deliveryId, schoolId: school.schoolId }),
    );

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ["Date"] });

    const [dana, ida, rosa] = await Promise.all(
      ["Dana", "Ida", "Rosa"].map((name) => userFixture({ name })),
    );

    people = { dana, ida, rosa } as typeof people;

    school = await makeOneSchool({
      classes: [{ grade: "6", name: "6A", students: [ANA], subjects: ["math"] }],
      families: [
        {
          children: [{ maySee: true, name: ANA }],
          email: people.rosa.email,
          name: ["Rosa", "Reis"],
          relation: "mother",
        },
      ],
      staff: [
        { email: people.dana.email, name: ["Dana", "Cole"], role: "principal" },
        {
          email: people.ida.email,
          name: ["Ida", "Lund"],
          place: { inClass: "6A" },
          role: "teacher",
        },
      ],
    });

    await asAccount(people.rosa, () =>
      changeSchool(writeToTeacher, {
        personId: school.personId(ANA),
        teacherId: school.personId(["Ida", "Lund"]),
        words: "Ana is sleeping badly.",
      }),
    );

    vi.setSystemTime(inDays(1));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("writes once a day to who has it, until they open it, and never says what it's about", async () => {
    const [first] = await readWaiting();
    const id = first?.id ?? "";

    expect(first).toMatchObject({ canRemind: true, isMine: false, remindedOn: null });

    const pressed = await Promise.all([remind(id), remind(id)]);

    expect(pressed.map(({ status }) => status).toSorted()).toStrictEqual(["ready", "refused"]);
    await expect(readWaiting()).resolves.toMatchObject([{ remindedOn: expect.any(String) }]);

    const { died, reminded } = await runSchoolWork(school.schoolId);

    expect(died).toStrictEqual([]);
    expect(reminded).toStrictEqual([school.personId(["Ida", "Lund"])]);

    vi.setSystemTime(inDays(1));

    await expect(remind(id)).resolves.toMatchObject({ status: "ready" });

    // She opens it before the email leaves.
    await asAccount(people.ida, () => changeSchool(openMessage, { deliveryId: id }));

    await expect(runSchoolWork(school.schoolId)).resolves.toMatchObject({ reminded: [] });

    await expect(remind(id)).resolves.toMatchObject({ reason: "alreadyOpened", status: "refused" });
  });
});
