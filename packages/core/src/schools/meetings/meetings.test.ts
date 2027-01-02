import { randomUUID } from "node:crypto";
import { eq, foundRow, matching, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeOneSchool } from "../_test-utils/one-school";
import { type Account, asAccount } from "../_test-utils/sign-in";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { listQuestions } from "../families/list-questions";
import { bookMeeting, bookTogether, listMeetingsTogether, seeMeetingTimes } from "./book-meeting";
import { cancelMeeting, listMyMeetings, offerMeetings } from "./offer-times";

vi.mock("../messages/channels/open-channels", () => ({ openChannels: () => new Map() }));

const ANA = ["Ana", "Reis"] as const;
const LEO = ["Leo", "Reis"] as const;
const TOM = ["Tom", "Reis"] as const;
const EVE = ["Eve", "Holt"] as const;

const teach = (account: Account, name: readonly [string, string], inClass: string) =>
  ({ email: account.email, name, place: { inClass }, role: "teacher" }) as const;

describe("meetings with teachers", { timeout: 60_000 }, () => {
  let school: Awaited<ReturnType<typeof makeOneSchool>>;
  let people: Record<"ida" | "max" | "mother" | "other" | "pia", Account>;

  const as = <T>(person: keyof typeof people, act: () => Promise<T>): Promise<T> =>
    asAccount(people[person], act);

  const offer = (teacher: "ida" | "max" | "pia", className: string, minutes = 10) =>
    as(teacher, () =>
      changeSchool(offerMeetings, {
        classId: school.classId(className),
        evenings: [{ day: "2026-09-10", ends: "18:30", starts: "18:00" }],
        how: "inPerson",
        minutes,
        personIds: null,
        place: "Room 4",
      }),
    );

  /** How many times Ana's family was written to about her. */
  const countLetters = () =>
    school.within((db) =>
      db.query.messageDeliveries
        .findMany({ where: { message: { aboutId: school.personId(ANA) } } })
        .then(({ length }) => length),
    );

  /** The copy of a teacher's invitation about one child, for one adult. */
  const copyOf = async (child: readonly [string, string], adult: readonly [string, string]) => {
    const copy = await school.within((db) =>
      db.query.messageDeliveries
        .findFirst({
          where: { message: { aboutId: school.personId(child) }, personId: school.personId(adult) },
        })
        .then(foundRow),
    );

    return copy.id;
  };

  beforeEach(async () => {
    vi.useFakeTimers({ now: new Date("2026-09-08T15:00:00Z"), toFake: ["Date"] });

    const [ida, max, pia, mother, other] = await Promise.all(
      ["Ida", "Max", "Pia", "Rosa", "Olaf"].map((name) => userFixture({ name })),
    );

    people = { ida, max, mother, other, pia } as typeof people;

    school = await makeOneSchool({
      classes: [
        { grade: "6", name: "6A", students: [ANA, EVE], subjects: ["math"] },
        { grade: "7", name: "7A", students: [LEO], subjects: ["math"] },
        { grade: "8", name: "8A", students: [TOM], subjects: ["math"] },
      ],
      families: [
        {
          children: [ANA, LEO, TOM].map((name) => ({ maySee: true, name })),
          email: people.mother.email,
          name: ["Rosa", "Reis"],
          relation: "mother",
        },
        {
          children: [{ maySee: true, name: EVE }],
          email: people.other.email,
          name: ["Olaf", "Holt"],
          relation: "father",
        },
      ],
      staff: [
        teach(people.ida, ["Ida", "Vance"], "6A"),
        teach(people.max, ["Max", "Ode"], "7A"),
        teach(people.pia, ["Pia", "Lund"], "8A"),
      ],
    });
  }, 60_000);

  afterEach(() => {
    vi.useRealTimers();
  });

  it("gives a time to one of the two families that press it at once, and lets the other pick again", async () => {
    await offer("ida", "6A");

    const copies = {
      mother: await copyOf(ANA, ["Rosa", "Reis"]),
      other: await copyOf(EVE, ["Olaf", "Holt"]),
    };

    const seen = await as("mother", () =>
      askSchool(seeMeetingTimes, { deliveryId: copies.mother }),
    );

    const [slotId = "", nextId = ""] =
      seen.status === "ready" ? seen.data.times.map(({ id }) => id) : [];

    const book = (person: "mother" | "other", id: string | null) =>
      as(person, () => changeSchool(bookMeeting, { deliveryId: copies[person], slotId: id }));

    const both = await Promise.all([book("mother", slotId), book("other", slotId)]);

    expect(both.map(({ status }) => status).toSorted()).toStrictEqual(["ready", "refused"]);
    expect(both.find(({ status }) => status === "refused")).toMatchObject({ reason: "taken" });

    const late = both[0]?.status === "refused" ? "mother" : "other";

    await expect(book(late, nextId)).resolves.toMatchObject({ status: "ready" });

    const mine = await as("ida", () => askSchool(listMyMeetings, {}));

    expect(mine).toMatchObject({ status: "ready" });

    const taken = mine.status === "ready" ? mine.data.filter(({ childId }) => childId) : [];

    expect(taken.map(({ child }) => child ?? "").toSorted()).toStrictEqual([
      "Ana Reis",
      "Eve Holt",
    ]);

    // Another teacher's time isn't theirs to take away.
    const cancel = (teacher: "ida" | "max", id: string) =>
      as(teacher, () => changeSchool(cancelMeeting, { slotId: id }));

    await expect(cancel("max", slotId)).resolves.toMatchObject({ status: "notFound" });

    // Given back, it's anybody's again.
    await book(late, null);

    const after = await as("ida", () => askSchool(listMyMeetings, {}));

    expect(after.status === "ready" && after.data.filter(({ childId }) => childId)).toHaveLength(1);

    await expect(cancel("ida", slotId)).resolves.toMatchObject({ status: "ready" });

    const left = await as("ida", () => askSchool(listMyMeetings, {}));

    expect(left.status === "ready" && left.data.filter(({ childId }) => childId)).toHaveLength(0);
  });

  it("writes to a family once when the same hours are sent twice, and again when there are more", async () => {
    await offer("ida", "6A");

    await expect(offer("ida", "6A")).resolves.toMatchObject({ data: { times: 0 } });
    await expect(countLetters()).resolves.toBe(1);

    await as("ida", () =>
      changeSchool(offerMeetings, {
        classId: school.classId("6A"),
        evenings: [{ day: "2026-09-12", ends: "10:00", starts: "09:30" }],
        how: "inPerson",
        minutes: 10,
        personIds: null,
      }),
    );

    await expect(countLetters()).resolves.toBe(2);
  });

  it("keeps a booked place on its page until it ends, and asks nobody for a time they have", async () => {
    await offer("ida", "6A");
    await offer("ida", "6A", 5);

    const deliveryId = await copyOf(ANA, ["Rosa", "Reis"]);
    const see = () => as("mother", () => askSchool(seeMeetingTimes, { deliveryId }));

    const listAsked = async () => {
      const asked = await as("mother", () => askSchool(listQuestions, {}));
      return asked.status === "ready" ? asked.data.length : null;
    };

    // Asked twice, it's one thing to do.
    await expect(listAsked()).resolves.toBe(1);

    const seen = await see();
    const slotId = seen.status === "ready" ? (seen.data.times[0]?.id ?? "") : "";
    await as("mother", () => changeSchool(bookMeeting, { deliveryId, slotId }));

    await expect(listAsked()).resolves.toBe(0);
    await expect(offer("ida", "6A")).resolves.toMatchObject({ status: "ready" });
    await expect(listAsked()).resolves.toBe(0);

    // Six o'clock in Chicago, and a few minutes into it.
    vi.setSystemTime(new Date("2026-09-10T23:04:00Z"));

    await expect(see()).resolves.toMatchObject({
      data: { taken: { id: slotId, place: "Room 4" }, times: [{}, {}] },
    });

    vi.setSystemTime(new Date("2026-09-10T23:10:00Z"));

    await expect(see()).resolves.toMatchObject({ data: { taken: null } });
  });

  it("says where a talk is before anybody books it, and keeps a video's address for whoever did", async () => {
    await offer("ida", "6A");

    await as("max", () =>
      changeSchool(offerMeetings, {
        classId: school.classId("7A"),
        evenings: [{ day: "2026-09-10", ends: "18:30", starts: "18:00" }],
        how: "video",
        minutes: 10,
        personIds: null,
        place: "https://meet.example.com/max",
      }),
    );

    const mother = ["Rosa", "Reis"] as const;

    const see = (deliveryId: string) =>
      as("mother", () => askSchool(seeMeetingTimes, { deliveryId }));

    await expect(see(await copyOf(ANA, mother))).resolves.toMatchObject({
      data: { times: expect.arrayContaining([expect.objectContaining({ place: "Room 4" })]) },
    });

    const byVideo = await copyOf(LEO, mother);
    const seen = await see(byVideo);
    const times = seen.status === "ready" ? seen.data.times : [];

    expect(times.map(({ how, place }) => ({ how, place }))).toContainEqual({
      how: "video",
      place: null,
    });

    await as("mother", () =>
      changeSchool(bookMeeting, { deliveryId: byVideo, slotId: times[0]?.id ?? "" }),
    );

    await expect(see(byVideo)).resolves.toMatchObject({
      data: { taken: { place: "https://meet.example.com/max" } },
    });
  });

  it("shows one parent nothing of the other's meeting, and each books their own", async () => {
    const father = school.personId(["Olaf", "Holt"]);

    await school.within((db) =>
      db
        .insert(tables.guardians)
        .values({
          adultId: father,
          childId: school.personId(ANA),
          getsMessages: true,
          maySee: true,
          relation: "father",
        })
        .returning()
        .then(foundRow),
    );

    await offer("ida", "6A");

    const copies = {
      mother: await copyOf(ANA, ["Rosa", "Reis"]),
      other: await copyOf(ANA, ["Olaf", "Holt"]),
    };

    const see = async (person: "mother" | "other") => {
      const seen = await as(person, () =>
        askSchool(seeMeetingTimes, { deliveryId: copies[person] }),
      );

      if (seen.status !== "ready") {
        throw new Error(seen.status);
      }

      return seen.data;
    };

    const book = (person: "mother" | "other", slotId: string | null) =>
      as(person, () => changeSchool(bookMeeting, { deliveryId: copies[person], slotId }));

    const { times } = await see("mother");
    const [hers, his] = times;

    await book("mother", hers?.id ?? "");

    await expect(see("other")).resolves.toMatchObject({ taken: null });

    // Neither moving one nor giving one back touches hers.
    await book("other", his?.id ?? "");
    await book("other", null);

    await expect(see("mother")).resolves.toMatchObject({ taken: { id: hers?.id } });
    await expect(see("other")).resolves.toMatchObject({ taken: null });
  });

  it("asks who may hear about each child, though they're booked together", async () => {
    await offer("ida", "6A");
    await offer("max", "7A");

    const suggested = await as("mother", () => askSchool(listMeetingsTogether, {}));
    const picks = suggested.status === "ready" ? suggested.data : [];
    const [ana, leo] = ["Ana", "Leo"].map((name) => picks.find(({ child }) => child === name));

    await school.within((db) =>
      db
        .update(tables.guardians)
        .set({ getsMessages: false, mayPickUp: false, maySee: false })
        .where(
          matching.guardians({
            adultId: school.personId(["Rosa", "Reis"]),
            childId: school.personId(LEO),
          }),
        ),
    );

    await expect(
      as("mother", () =>
        changeSchool(bookTogether, {
          deliveryId: ana?.deliveryId ?? "",
          others: [{ deliveryId: leo?.deliveryId ?? "", slotId: leo?.slotId ?? "" }],
          slotId: ana?.slotId ?? "",
        }),
      ),
    ).resolves.toStrictEqual({ reason: "notFound", status: "refused" });

    await expect(
      school.within((db) =>
        db.$count(tables.meetingSlots, matching.meetingSlots({ takenById: { isNotNull: true } })),
      ),
    ).resolves.toBe(0);
  });

  it("puts three children's teachers one after another, booked with one tap or not at all", async () => {
    await offer("ida", "6A");
    await offer("max", "7A");
    await offer("pia", "8A");

    const suggested = await as("mother", () => askSchool(listMeetingsTogether, {}));
    const picks = suggested.status === "ready" ? suggested.data : [];
    const times = picks.map(({ startsAt }) => startsAt).toSorted();

    expect(new Set(times).size).toBe(3);
    expect(picks.map(({ child }) => child).toSorted()).toStrictEqual(["Ana", "Leo", "Tom"]);

    const [first, ...others] = picks.map(({ deliveryId, slotId }) => ({ deliveryId, slotId }));

    if (!first) {
      throw new Error("Nothing to book");
    }

    const all = { ...first, others };

    // Somebody else's invitation isn't hers to book with.
    await expect(
      as("mother", () =>
        changeSchool(bookTogether, {
          ...all,
          others: [{ deliveryId: randomUUID(), slotId: others[0]?.slotId ?? "" }],
        }),
      ),
    ).resolves.toMatchObject({ status: "refused" });

    // The last of them goes while she looks.
    const lastId = others.at(-1)?.slotId ?? "";

    const release = (takenById: string | null) =>
      school.within((db) =>
        db
          .update(tables.meetingSlots)
          .set({ takenById })
          .where(eq(tables.meetingSlots.id, lastId))
          .returning()
          .then(foundRow),
      );

    await release(school.personId(["Olaf", "Holt"]));

    await expect(as("mother", () => changeSchool(bookTogether, all))).resolves.toMatchObject({
      reason: "taken",
      status: "refused",
    });

    const countHers = () =>
      school.within((db) =>
        db.$count(
          tables.meetingSlots,
          eq(tables.meetingSlots.takenById, school.personId(["Rosa", "Reis"])),
        ),
      );

    await expect(countHers()).resolves.toBe(0);

    await release(null);

    await expect(as("mother", () => changeSchool(bookTogether, all))).resolves.toMatchObject({
      data: { booked: 3 },
    });

    await expect(countHers()).resolves.toBe(3);
  });
});
