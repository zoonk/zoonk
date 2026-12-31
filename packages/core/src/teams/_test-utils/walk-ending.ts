import { db, foundRow, tables } from "@zoonk/db";
import { MS_PER_HOUR, MS_PER_MINUTE } from "@zoonk/utils/date";
import { expect, vi } from "vitest";
import { readPlans } from "../../contracts/read-plans";
import { askTeams } from "../access/run-teams-capability";
import { NOTHING_MADE } from "../joining/_utils/list-contract";
import { undoLot } from "../joining/_utils/undo-lot";
import { joinByDomain } from "../joining/ask-to-join";
import { authorizePayer } from "../money/change-plan";
import { bringBack, endStay, openStay } from "../people/stays";
import { anEmail } from "./an-email";
import { deleteAccount } from "./delete-account";
import { type EndingCase, endsAtOnce } from "./ending-cases";
import { CARD_CENTS } from "./model-plans";
import { type PlanWorld, makePlanWorld } from "./plan-world";
import { CONTRACT_CENTS } from "./sent-contract";
import { provenUser, signedInAs } from "./sign-in";

const LAST_DAY = "2027-04-10";
const NEXT_DAY = "2027-04-11";
const DAYS_BEFORE = 9;

/** Three, so two are still there without its owner, and a plan that went on would ask for them. */
const TEAM = ["Ada", "Jo", "Max"];
const DAYS_IN_APRIL = 30;

/** Hours of the plan's last day. */
const IMPORTED = 9.5;
const BEFORE = 10.5;
const END = 11;
const BILLED_FIRST = 11.2;
const AFTER = 11.5;
const BILLED_AFTER = 11.8;

/** Everybody this company can meet, and what each of them does there. */
async function makeEndingWorld() {
  const world = await makePlanWorld({ people: TEAM, since: "2027-04-01" });
  const { address, db: client, organizationId } = world;
  const emailDomain = `${organizationId}.example`;
  await client.update(tables.teamsCompanies).set({ emailDomain });

  const [zoe, yan] = await Promise.all([
    provenUser({ email: `zoe@${emailDomain}`, name: "Zoe" }),
    provenUser({ email: `yan@${emailDomain}`, name: "Yan" }),
  ]);

  const findPerson = async (name: string) =>
    foundRow(await client.query.teamsPeople.findFirst({ where: { name } })).id;

  const run = (act: (given: Parameters<typeof openStay>) => Promise<unknown>, name: string) =>
    findPerson(name).then((personId) =>
      db.transaction((tx) => act([tx, { now: new Date(), organizationId, personId }])),
    );

  const ask = (userId: string) =>
    signedInAs(userId, () => joinByDomain({ address, locale: "en", name: "Zoe" }));

  const letKimIn = async () => {
    await client
      .insert(tables.teamsPeople)
      .values({ approvedAt: new Date(), email: anEmail(), name: "Kim" });

    await run((given) => openStay(...given), "Kim");
  };

  const takeOut = (name: string) => run((given) => endStay(...given), name);

  const undoImport = async () => {
    const added = [await findPerson("Kim")];
    const made = { ...NOTHING_MADE, added, addedCount: 1 };
    const now = new Date();
    await db.transaction((tx) => undoLot(tx, { made, now, organizationId, since: now, size: 100 }));
  };

  /** Whoever has it now pays with a card of their own, whose days begin once the old plan's are over. */
  const expectPayer = async ({ from, userId }: { from: string; userId: string }) => {
    const { status } = await signedInAs(userId, () =>
      askTeams(authorizePayer, { company: address, input: {} }),
    );

    expect(status).toBe("ready");

    vi.setSystemTime(Date.now() + MS_PER_MINUTE);

    await expect(world.canPay()).resolves.toBe(true);

    await world.payByCard();

    const { cards } = await readPlans({
      now: new Date(),
      organizationIds: [organizationId],
      product: "teams",
    });

    expect(cards.at(-1)).toMatchObject({ startsOn: new Date(from), stopsOn: null });
  };

  return {
    ...world,
    acts: {
      "Jo is taken out": () => takeOut("Jo"),
      "Jo is taken out and back": async () => {
        await takeOut("Jo");
        await run((given) => bringBack(...given), "Jo");
      },
      "Kim is let in": letKimIn,
      "Kim's import is undone": undoImport,
      "Zoe asks to join": () => ask(zoe.id),
      "Zoe asks, deletes and Yan asks": async () => {
        await ask(zoe.id);
        await deleteAccount(zoe.id, "loses what comes after it");
        await ask(yan.id);
      },
      nobody: async () => null,
    } satisfies Record<EndingCase["who"], () => Promise<unknown>>,
    expectPayer,
    letKimIn,
    takeOut,
    yan,
    zoe,
  };
}

type EndingWorld = Awaited<ReturnType<typeof makeEndingWorld>>;

async function endPlan({ end, isLost }: EndingCase, world: EndingWorld): Promise<void> {
  if (end === "its owner deletes their account") {
    await deleteAccount(world.ownerId, isLost ? "loses what comes after it" : "works");
  } else if (end === "it closes and opens again") {
    await world.failStripe(isLost ? Number.POSITIVE_INFINITY : 0);
    await world.close();
    await world.open();
    await world.failStripe(0);
  } else if (end === "Stripe ends it") {
    const id = String(world.fake.rows.subscriptions[0]?.id);
    await (isLost ? world.fake.client.subscriptions.cancel(id) : world.stopTrying());
  } else if (end === "our team ends it today") {
    await expect(world.endContract("a", LAST_DAY)).resolves.toStrictEqual({ status: "done" });
  } else {
    const terms = { from: NEXT_DAY, to: "2028-04-10" };

    await expect(world.agree("b", terms)).resolves.toMatchObject({ status: "given" });
  }
}

/** With nobody told, a company goes on until somebody asks to join or our job looks. */
function isFoundLate({ end, isLost, job, when, who }: EndingCase): boolean[] {
  if (end !== "its owner deletes their account" || !isLost || job !== "the next day") {
    return [false];
  }

  // Of two at once, whoever asks can be there before the account goes.
  const isAsked = who !== "nobody" && (when === "after" || when === "at once");
  return isAsked && when === "after" ? [false] : [true, ...(isAsked ? [false] : [])];
}

/** Whether Kim was there on the last day while the plan was on. Undone while its month goes on, an import never was. */
function isKimThere(one: EndingCase): boolean[] {
  const { end, isLost, job, when, who } = one;

  if (who !== "Kim is let in" && who !== "Kim's import is undone") {
    return [false];
  }

  if (when === "at once") {
    return [true, false];
  }

  const isLetIn = who === "Kim is let in";

  if (when === "before") {
    return [isLetIn];
  }

  if (when === "after") {
    return [isLetIn !== endsAtOnce(one)];
  }

  // For all we know the month still goes on when Stripe ended it and didn't say so.
  return [!isLetIn && !(end === "Stripe ends it" && isLost && job === "the next day")];
}

const countDay = (people: number) => (people > 1 ? people : 0);

/** Three from April 1, and one alone is free. Whoever was there on a day while the plan was on counts, whole. */
function listExpected(one: EndingCase): number[] {
  const { isAlone, plan } = one;
  const price = plan === "card" ? CARD_CENTS : CONTRACT_CENTS;
  const there = isAlone ? 1 : TEAM.length;

  return isFoundLate(one).flatMap((isLate) =>
    isKimThere(one).map((isKim) => {
      const lastDay = countDay(there + Number(isKim));
      const personDays = DAYS_BEFORE * TEAM.length + lastDay + (isLate ? countDay(there) : 0);
      return Math.round((personDays * price) / DAYS_IN_APRIL);
    }),
  );
}

async function readAskedFor({ plan }: EndingCase, world: PlanWorld): Promise<number> {
  const { card, payments } = await world.readAsked();

  // Each card is asked for its own, and the first is the one that ended.
  const asked =
    plan === "card"
      ? card.filter(({ method }) => method === "pm_1")
      : payments.filter(({ contract, kind }) => contract === "a" && kind === "used");

  return asked.reduce((sum, { cents }) => sum + cents, 0);
}

/** Who has the company once they asked. */
const OWNS_IT: Partial<Record<EndingCase["who"], "yan" | "zoe">> = {
  "Zoe asks to join": "zoe",
  "Zoe asks, deletes and Yan asks": "yan",
};

async function passLastDay(one: EndingCase, world: EndingWorld): Promise<void> {
  const { job, when, who } = one;

  const act = async (from?: string) => {
    await world.acts[who]();
    const owner = OWNS_IT[who];

    if (from && owner) {
      await world.expectPayer({ from, userId: world[owner].id });
    }
  };

  if (when === "before") {
    world.at(LAST_DAY, BEFORE);
    await act();
  }

  world.at(LAST_DAY, END);
  await Promise.all([endPlan(one, world), ...(when === "at once" ? [act()] : [])]);

  if (job === "right after it ended") {
    world.at(LAST_DAY, BILLED_FIRST);
    await world.runJob();
  }

  if (when === "after") {
    world.at(LAST_DAY, AFTER);
    await act(NEXT_DAY);
  }

  if (job === "after who came or left") {
    world.at(LAST_DAY, BILLED_AFTER);
    await world.runJob();
  }

  if (when === "the next day") {
    world.at(NEXT_DAY);
    await act(isFoundLate(one).includes(true) ? "2027-04-12" : NEXT_DAY);
    vi.setSystemTime(Date.now() + MS_PER_MINUTE);
  } else {
    world.at(NEXT_DAY);
  }

  await world.passHour();
}

/** One plan, how it ends, and who comes or goes around that moment: it asks for the same whenever its bill is made. */
export async function expectEnding(
  one: EndingCase,
  stripe: { client: Record<string, unknown> },
): Promise<void> {
  const world = await makeEndingWorld();
  stripe.client = world.fake.client;

  await (one.plan === "card"
    ? world.payByCard()
    : world.agree("a", { from: "2027-04-01", to: "2027-12-31" }));

  if (one.isAlone) {
    world.at("2027-04-09");
    await world.takeOut("Jo");
    await world.takeOut("Max");
  }

  world.at(LAST_DAY);
  await world.passHour();

  if (one.who === "Kim's import is undone") {
    world.at(LAST_DAY, IMPORTED + MS_PER_MINUTE / MS_PER_HOUR);
    await world.letKimIn();
  }

  await passLastDay(one, world);

  for (const day of ["2027-05-01", "2027-05-02", "2027-06-02"]) {
    world.at(day);
    // oxlint-disable-next-line no-await-in-loop -- Days come one after the other.
    await world.passHour();
  }

  expect(listExpected(one)).toContain(await readAskedFor(one, world));

  // The card of the plan that ended is over in Stripe too, whoever pays with another now.
  const [first] = one.plan === "card" ? world.fake.rows.subscriptions : [];

  expect(first?.ended_at).not.toBeNull();
}
