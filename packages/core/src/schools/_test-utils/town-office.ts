import { randomUUID } from "node:crypto";
import { db, tables } from "@zoonk/db";
import { sendEmail } from "@zoonk/mailer";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { vi } from "vitest";
import { askSchool } from "../access/run-school-capability";
import { openSchool } from "../schools/open-school";
import { writeSchool } from "../seed/write-school";
import { addSchoolsToTown, answerSchool, answerTownAsk, letGoOfSchool } from "../town/change-town";
import { inviteTownLeaders } from "../town/invite-leaders";
import { listTownSchools } from "../town/list-town-schools";
import { seeTownStart } from "../town/town-start";
import { type Account, asAccount } from "./sign-in";
import { ready } from "./test-school";
import { withinSchool } from "./within-school";

/** Enough of an id to tell two lists apart. */
const SHORT_ID = 8;

export const PLACE = { place: "US-TX", timeZone: "America/Chicago", year: 2026 } as const;

/** The official list of a town of its own, so no other test's schools are in it. */
export async function addList(count: number, place = "US-TX") {
  const town = `Vale ${randomUUID().slice(0, SHORT_ID)}`;

  const rows = Array.from({ length: count }, (_, index) => ({
    authority: town,
    id: randomUUID(),
    isPublic: true,
    name: `School ${index + 1}`,
    number: String(index),
    place,
    searchName: `school ${index + 1} ${town.toLowerCase()} tx`,
    town: `${town}, TX`,
  }));

  await db.insert(tables.officialSchools).values(rows);
  return { ids: rows.map(({ id }) => id), town };
}

export async function makeOffice({
  confirmed = true,
  hasPlan = false,
  name = "Vale schools",
}: { confirmed?: boolean; hasPlan?: boolean; name?: string } = {}) {
  const key = randomUUID();
  const account = await userFixture({ name: "Tess Moreau" });

  const townId = await writeSchool({
    ...PLACE,
    classes: [],
    confirmed,
    contract: hasPlan ? undefined : null,
    key,
    kind: "network",
    name,
    staff: [
      {
        email: account.email,
        name: ["Tess", "Moreau"],
        place: { network: true },
        role: "townOffice",
      },
    ],
  });

  const act = <T>(run: () => Promise<T>) => asAccount(account, run);

  return {
    act,
    add: (officialSchoolIds: readonly string[], names: readonly string[] = []) =>
      act(() =>
        addSchoolsToTown({
          names: [...names],
          officialSchoolIds: [...officialSchoolIds],
          schoolId: townId,
        }),
      ),
    email: account.email,
    invite: (schoolId: string, leader: { email?: string; name?: string } = {}) =>
      act(() => inviteTownLeaders([{ email: null, name: "Rosa Lira", ...leader, schoolId }])),
    key,
    letGo: (insideId: string) => act(() => letGoOfSchool({ insideId, schoolId: townId })),
    /** Answers whoever said yes for a school, as the screen shows them. */
    letIn: (insideId: string, seen: { email: string; name: string }, isYes = true) =>
      act(() =>
        answerSchool({
          insideId,
          isYes,
          schoolId: townId,
          seen: { email: seen.email, name: seen.name },
        }),
      ),
    list: () => act(() => ready(askSchool(listTownSchools, { schoolId: townId }))),
    start: () => act(() => ready(askSchool(seeTownStart, { schoolId: townId }))),
    townId,
  };
}

/** A town with one school nobody is in yet. */
export async function addOne() {
  const { ids } = await addList(1);
  const office = await makeOffice();
  await office.add(ids);
  const { waiting } = await office.start();
  return { id: waiting[0]?.id ?? "", ids, office };
}

/** Somebody who opened the school on their own, as anybody can. */
export async function openAlone(
  officialSchoolId: string,
  { apart = false, name = "Rosa Lira" } = {},
) {
  const account = await userFixture({ name });

  const opened = await asAccount(account, () =>
    openSchool({
      apart,
      from: "list",
      key: randomUUID(),
      officialSchoolId,
      timeZone: PLACE.timeZone,
    }),
  );

  if (opened.status !== "opened") {
    throw new Error(`The school didn't open: ${opened.status}`);
  }

  return { account, schoolId: opened.schoolId };
}

export const answer = (account: Account, input: Parameters<typeof answerTownAsk>[0]) =>
  asAccount(account, () => answerTownAsk(input));

export const findSchool = (id: string) => db.query.schools.findFirst({ where: { id } });

export const historyOf = (schoolId: string) =>
  withinSchool(schoolId, async (client) => {
    const rows = await client.query.schoolHistories.findMany({ orderBy: { createdAt: "asc" } });
    return rows.map(({ capability }) => capability);
  });

export const sentTo = (email: string) =>
  vi
    .mocked(sendEmail)
    .mock.calls.map(([mail]) => mail)
    .filter(({ to }) => to === email);

/** What opens each invitation somebody got by email. */
export const linksTo = (email: string) =>
  sentTo(email).flatMap(
    ({ htmlBody }) => /\/join#(?<link>[\w-]+)/u.exec(htmlBody ?? "")?.groups?.link ?? [],
  );
