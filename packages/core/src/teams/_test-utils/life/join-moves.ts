import { expect } from "vitest";
import { approvePeople, declinePeople } from "../../joining/answer-people";
import { makeJoinLink } from "../../joining/join-links";
import { joinPeople } from "../../people/same-people";
import { type Life } from "./life";
import { type Entered } from "./life-model";
import { type Place, newPlace } from "./life-people";
import { type PeopleStep } from "./people-steps";
import { findToChange, idOf, nameIds, press } from "./press";
import { joinEntries } from "./two-entries";

/** More than any life brings by one link. */
const MANY = 100;

const JOINED: Record<Entered, string> = {
  closed: "waits",
  in: "in",
  needsPlan: "waits",
  notYet: "waits",
  taken: "waits",
};

const findMine = ({ model }: Life, name: string) =>
  model.places.find((place) => model.isHere(place) && place.account === name);

/** Whoever the company named is in without a yes, as one person with what their account asked for before. */
function enterInvited(life: Life, { invited, name }: { invited: Place; name: string }): Entered {
  const mine = findMine(life, name);

  if (mine) {
    return joinEntries(life.model, { invited, mine });
  }

  invited.account = name;
  return life.model.enter(invited);
}

/** Somebody with a proven email of the company's: theirs already when it named them, or else they wait for a yes. */
function join(life: Life, { name, typed }: { name: string; typed: string }): string {
  const { model } = life;

  const invited = model.places.find(
    (place) => model.isHere(place) && place.isYes && place.account === null && place.email === name,
  );

  if (invited) {
    return JOINED[enterInvited(life, { invited, name })];
  }

  const mine = findMine(life, name);

  if (mine) {
    return JOINED[model.enter(mine)];
  }

  model.places.push(newPlace(typed, { account: name, isYes: false }));
  return "waits";
}

const meet = ({ model }: Life, name: string) => {
  if (!model.accounts.has(name)) {
    model.accounts.set(name, "works");
  }

  return model.works(name);
};

export async function joinByLink(
  life: Life,
  { by, name, typed }: Extract<PeopleStep, { what: "join by a link" }>,
): Promise<void> {
  const { model, world } = life;

  const made = await press(life, {
    by,
    capability: makeJoinLink,
    isSettled: false,
    run: () => "ready",
    sent: { maxPeople: MANY },
  });

  if (!made || !meet(life, name)) {
    return;
  }

  const token = makeJoinLink.output.parse(made).path.split("/").at(-1) ?? "";
  const wasClosed = model.plan.isClosed;
  const { status } = await world.joinWithLink(name, { token, typed });

  if (!wasClosed) {
    model.settle();
  }

  expect({ status }).toStrictEqual({
    status: model.plan.isClosed ? "ended" : join(life, { name, typed }),
  });

  await nameIds(life);
}

export async function joinByEmail(
  life: Life,
  { name, typed }: Extract<PeopleStep, { what: "join by their email" }>,
): Promise<void> {
  const { model, world } = life;

  if (!meet(life, name)) {
    return;
  }

  // One its owner closed is nobody's to open but theirs.
  const isShut = model.plan.isClosed && !model.isAbandoned;
  const { status } = await world.joinByDomain(name, typed);

  const answer = () => {
    if (isShut) {
      return "ended";
    }

    model.settle();

    if (!model.plan.isClosed) {
      return join(life, { name, typed });
    }

    const isTheirs =
      !model.places.some((place) => model.mayAct(place, "runs")) &&
      !model.places.some(
        (place) => place.isOut && (place.account === name || place.email === name),
      );

    if (!isTheirs) {
      return "ended";
    }

    join(life, { name, typed });
    model.open();
    const place = model.places.find((one) => model.isHere(one) && one.account === name);

    if (place) {
      model.own(place);
    }

    return "in";
  };

  expect({ status }).toStrictEqual({ status: answer() });

  await nameIds(life);
}

export async function accept(
  life: Life,
  { name }: Extract<PeopleStep, { what: "accept an invitation" }>,
): Promise<void> {
  const { model, world } = life;
  const place = model.get(name);

  if (
    !place ||
    !model.isHere(place) ||
    !place.isYes ||
    place.account !== null ||
    place.email === null ||
    !meet(life, name)
  ) {
    return;
  }

  const { status } = await world.openInvitation(name, name);

  const answer = () => {
    if (model.plan.isClosed) {
      return "ended";
    }

    model.settle();

    if (model.plan.isClosed) {
      return "ended";
    }

    return JOINED[enterInvited(life, { invited: place, name })];
  };

  expect({ status }).toStrictEqual({ status: answer() });
}

export async function answerAsked(
  life: Life,
  { by, isYes, names }: Extract<PeopleStep, { what: "answer who asked" }>,
): Promise<void> {
  const { model } = life;
  const ids = names.flatMap((name) => model.get(name)?.id ?? []);

  if (ids.length === 0) {
    return;
  }

  await press(life, {
    by,
    capability: isYes ? approvePeople : declinePeople,
    run: () => {
      const waiting = names
        .flatMap((name) => model.get(name) ?? [])
        .filter((place) => model.isHere(place) && !place.isYes);

      if (waiting.length === 0) {
        return "refused";
      }

      if (!isYes) {
        model.places = model.places.filter((place) => !waiting.includes(place));
        return "ready";
      }

      for (const place of waiting) {
        place.isYes = true;
        model.enter(place);
      }

      return "ready";
    },
    sent: { personIds: ids },
  });
}

/** Whoever runs the company says that an account and somebody on their list are one person. */
export function sayOne(
  life: Life,
  { by, listed: name, who }: Extract<PeopleStep, { what: "say two are one" }>,
): Promise<unknown> {
  const { model } = life;

  return press(life, {
    by,
    capability: joinPeople,
    run: (actor) => {
      const mine = findToChange(life, who, actor);
      const listed = findToChange(life, name, actor);

      if (typeof mine === "string") {
        return mine;
      }

      if (typeof listed === "string") {
        return listed;
      }

      // Two who both log in are two, and so is somebody nobody let in yet.
      if (!mine.isYes || mine.account === null || !listed.isYes || listed.account !== null) {
        return "refused";
      }

      joinEntries(model, { invited: listed, mine });
      return "ready";
    },
    sent: { listedId: idOf(life, name), personId: idOf(life, who) },
  });
}

export async function deleteIt(
  { model, world }: Life,
  { how, name }: Extract<PeopleStep, { what: "delete an account" }>,
): Promise<void> {
  if (!model.works(name)) {
    return;
  }

  await world.deleteAccount(name, how);

  if (how !== "fails") {
    model.accounts.set(name, "gone");
  }

  if (how !== "loses what comes after it" && model.places.some(({ account }) => account === name)) {
    model.settle();
  }
}

export async function ban(
  { model, world }: Life,
  { isBanned, name }: Extract<PeopleStep, { what: "ban" }>,
): Promise<void> {
  const account = model.accounts.get(name);

  if (account && account !== "gone") {
    await world.setBan(name, isBanned);
    model.accounts.set(name, isBanned ? "banned" : "works");
  }
}
