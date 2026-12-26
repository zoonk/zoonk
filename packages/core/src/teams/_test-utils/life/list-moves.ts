import { applyPeopleList } from "../../joining/apply-people-list";
import { readPeopleList, startPeopleList } from "../../joining/people-list";
import { undoPeopleList } from "../../joining/undo-people-list";
import { after } from "../model-calendar";
import { keyOf } from "../model-plans";
import { type Life } from "./life";
import { type LifeModel } from "./life-model";
import { type Listed, type Place, holds, newPlace } from "./life-people";
import { type PeopleStep } from "./people-steps";
import { nameIds, press, toDay } from "./press";

const FACTS = ["email", "first", "number"] as const;

/**
 * Who a line is, of whoever is there already: the very same name, with one email or with nothing that tells them apart.
 * Its page shows them as one, and whoever brings it leaves that so. One email under two names is a question it asks,
 * which starts as two people.
 */
const findSame = (model: LifeModel, line: Place): Place | undefined => {
  const named = model.places.filter(
    (place) => model.isHere(place) && place.isYes && place.name === line.name,
  );

  return (
    named.find(({ email }) => email !== null && email === line.email) ??
    named.find(({ email, number }) => number === null && (email === null || line.email === null))
  );
};

/** What a line says that wasn't so. An owner's facts change by an owner's hand alone. */
function listNews(actor: Place, { line, place }: { line: Place; place: Place }) {
  const says = Object.fromEntries(
    FACTS.filter((fact) => line[fact] !== null && line[fact] !== place[fact]).map((fact) => [
      fact,
      line[fact],
    ]),
  );

  const isFixed = place.role === "owns" && actor.role !== "owns";
  return isFixed || Object.keys(says).length === 0 ? [] : [{ name: place.name, says }];
}

/** Everything a list says, a part at a time, as our job moves it. */
export async function moveList(life: Life, name: string): Promise<void> {
  const { lists, model, world } = life;
  const list = lists.get(name);
  const listed = model.lists.find(({ id }) => id === name);

  if (!list?.isMoving || !listed) {
    return;
  }

  await world.runList(list.id);
  list.isMoving = false;
  model.settle();
  (listed.isUndone ? undoListed : addListed)(life, listed);
  await nameIds(life);
}

function addListed({ model }: Life, listed: Listed): void {
  const { known, left, people } = listed;
  const here = model.places.filter((place) => model.isHere(place));

  // Somebody may have come with it since, and it's theirs now.
  for (const place of people) {
    place.email = here.some(({ email }) => email === place.email) ? null : place.email;
  }

  model.places.push(...people);
  listed.added = people.map(({ name }) => name);

  for (const place of people) {
    model.enter(place);
  }

  for (const { name, says } of known) {
    const place = model.get(name);

    if (place && model.isHere(place)) {
      const { email, first, number } = place;
      listed.changed.push({ after: says, before: { email, first, number }, name });
      Object.assign(place, says);
    }
  }

  for (const name of left) {
    const place = model.get(name);

    if (place && model.isHere(place) && !holds(place.role, "runs")) {
      listed.ended.push({ last: place.last, name, role: place.role });
      model.leave(place);
    }
  }
}

/** What's there to undo. */
function withoutWhoStays(model: LifeModel, listed: Listed): Listed {
  const isThere = (name: string) => (model.get(name)?.oneAt ?? 0) <= listed.agreedAt;

  return {
    ...listed,
    added: listed.added.filter((name) => isThere(name)),
    changed: listed.changed.filter(({ name }) => isThere(name)),
    ended: listed.ended.filter(({ name }) => isThere(name)),
  };
}

/** It carries back what the list did, and nothing somebody decided since. */
function undoListed({ model }: Life, all: Listed): void {
  const listed = withoutWhoStays(model, all);

  for (const { last, name, role } of listed.ended) {
    const place = model.get(name);
    const isDecided = !place?.isOut || place.touchedAt > listed.agreedAt;

    if (place && !isDecided && (last === null || last >= model.today)) {
      const came = model.comeBack(place);

      if (came !== "closed" && came !== "taken") {
        Object.assign(place, { last, role });
      }
    }
  }

  for (const { after: says, before, name } of listed.changed) {
    const place = model.get(name);

    for (const fact of FACTS) {
      if (place && says[fact] !== undefined && place[fact] === says[fact]) {
        Object.assign(place, { [fact]: before[fact] });
      }
    }
  }

  const month = model.findMonth();

  const known = [
    ...model.plan.cards.filter(({ knownFrom }) => knownFrom !== null),
    ...model.plan.contracts,
  ].map((plan) => keyOf(plan));

  const added = model.places.filter(({ name }) => listed.added.includes(name));

  for (const place of added.filter((one) => !one.isOut)) {
    model.leave(place);
  }

  const isOwed = model.plan.contracts.some(
    ({ closedAt, endedOn }) => closedAt !== undefined && endedOn === model.today,
  );

  // Whoever never signed in leaves no record, and a month that goes on never had them.
  for (const place of added.filter(({ account }) => account === null)) {
    if (!isOwed || place.stays.length === 0) {
      for (const stay of place.stays) {
        stay.undone = { known, month };
      }

      place.name = `${place.name} (undone, ${listed.id})`;
      place.id = "undone";
      place.email = null;
    }
  }
}

export async function bringList(
  life: Life,
  step: Extract<PeopleStep, { what: "bring a list" }>,
): Promise<void> {
  const { lists, model, world } = life;
  const { by, isLate, list: name } = step;

  const people = step.people.map((one, index) =>
    newPlace(one.name, {
      email: one.email ? one.name : null,
      first: toDay(life, one.first),
      list: name,
      number: `${name}${index}`,
    }),
  );

  const known = model.places.filter(
    (place) => model.isHere(place) && place.isYes && place.number !== null,
  );

  const named = new Set(people.map((one) => one.name));

  const listed = step.moved.flatMap(({ first, name: who }) => {
    const place = known.find((one) => one.name === who && !named.has(who));
    const day = after(model.today, first);
    return place && place.role !== "owns" ? [{ day, place }] : [];
  });

  const rows = [
    ["Name", "Employee number", "Email", "First day"],
    ...people.map((place) => [
      place.name,
      place.number ?? "",
      place.email ? world.emailOf(place.name) : "",
      place.first ?? "",
    ]),
    ...listed.map(({ day, place }) => [place.name, place.number ?? "", "", day]),
  ];

  const started = await press(life, {
    by,
    capability: startPeopleList,
    isSettled: false,
    run: () => (rows.length > 1 ? "ready" : "refused"),
    sent: { fileName: "people.csv", sheets: [{ name: null, rows }] },
  });

  if (!started) {
    return;
  }

  const { id: listId } = startPeopleList.output.parse(started);
  const inFile = new Set(listed.map(({ place }) => place.name));

  const left = step.left.flatMap((who) => {
    const place = model.get(who);
    return place?.list && !inFile.has(who) ? [place] : [];
  });

  const record: Listed = {
    added: [],
    agreedAt: 0,
    agreedOn: model.today,
    changed: [],
    ended: [],
    id: name,
    isUndone: false,
    known: [],
    left: [],
    people: [],
  };

  const page = await world.press(by, readPeopleList, { listId });
  const { doubts } = readPeopleList.output.parse(page.status === "ready" ? page.data : null);

  const answers = Object.fromEntries(
    doubts.filter(({ isLikely }) => isLikely).map(({ id }) => [id, true]),
  );

  const agreed = await press(life, {
    by,
    capability: applyPeopleList,
    run: (actor) => {
      record.agreedAt = model.count;
      model.count += 1;

      const lines = people.map((line) => ({ line, place: findSame(model, line) }));

      const same = lines.flatMap(({ line, place }) => (place ? [{ line, place }] : []));
      const isSame = new Set(same.map(({ place }) => place.name));

      Object.assign(record, {
        known: [
          ...same.flatMap((one) => listNews(actor, one)),
          ...listed
            .filter(({ day, place }) => model.get(place.name)?.first !== day)
            .map(({ day, place }) => ({ name: place.name, says: { first: day } })),
        ],
        left: left
          .filter(
            (place) =>
              model.places.includes(place) &&
              model.isHere(place) &&
              place.isYes &&
              !holds(place.role, "runs") &&
              !isSame.has(place.name) &&
              // Their email is on it, so they're on it, by whichever name.
              !people.some(({ email }) => email !== null && email === place.email),
          )
          .map((place) => place.name),
        people: lines.flatMap(({ line, place }) => (place ? [] : [line])),
      });

      return "ready";
    },
    sent: { answers, left: left.map(({ id }) => id), listId },
  });

  if (agreed) {
    model.lists.push(record);
    lists.set(name, { id: listId, isMoving: true });

    if (!isLate) {
      await moveList(life, name);
    }
  }
}

const UNDO_DAYS = 30;

export async function undoList(
  life: Life,
  { by, list: name }: Extract<PeopleStep, { what: "undo a list" }>,
): Promise<void> {
  const { lists, model } = life;
  const listed = model.lists.find(({ id }) => id === name);
  const list = lists.get(name);

  // On the thirtieth day it's the hour that decides.
  if (!listed || !list || after(listed.agreedOn, UNDO_DAYS) <= model.today) {
    return;
  }

  const { added, changed } = withoutWhoStays(model, listed);

  const touched = [...added, ...changed.map((one) => one.name)].flatMap(
    (who) => model.get(who) ?? [],
  );

  const undone = await press(life, {
    by,
    capability: undoPeopleList,
    run: (actor) => {
      const names = new Set(touched.map((place) => place.name));
      const places = model.places.filter((place) => names.has(place.name));
      const hasOwner = places.some((place) => model.isHere(place) && place.role === "owns");

      const isRefused =
        listed.isUndone || (hasOwner && (actor.role !== "owns" || !model.hasOtherOwner(...places)));

      return isRefused ? "refused" : "ready";
    },
    sent: { listId: list.id },
  });

  if (undone) {
    listed.isUndone = true;
    list.isMoving = true;
    await moveList(life, name);
  }
}
