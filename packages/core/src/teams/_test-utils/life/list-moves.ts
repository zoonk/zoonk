import { applyPeopleList } from "../../joining/apply-people-list";
import { startPeopleList } from "../../joining/people-list";
import { undoPeopleList } from "../../joining/undo-people-list";
import { after } from "../model-calendar";
import { keyOf } from "../model-plans";
import { type Life } from "./life";
import { type Listed, holds, newPlace } from "./life-people";
import { type PeopleStep } from "./people-steps";
import { nameIds, press, toDay } from "./press";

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
  const { left, moved, people } = listed;
  model.places.push(...people);
  listed.added = people.map(({ name }) => name);

  for (const place of people) {
    model.enter(place);
  }

  for (const { first, name } of moved) {
    const place = model.get(name);

    if (place && model.isHere(place)) {
      listed.changed.push({ after: first, before: place.first, name });
      place.first = first;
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

/** It carries back what the list did, and nothing somebody decided since. */
function undoListed({ model }: Life, listed: Listed): void {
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

  for (const { after: written, before: earlier, name } of listed.changed) {
    const place = model.get(name);

    if (place && place.first === written) {
      place.first = earlier;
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

  const listed = step.moved.flatMap(({ first, name: who }) => {
    const place = known.find((one) => one.name === who);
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
    left: [],
    moved: [],
    people,
  };

  const agreed = await press(life, {
    by,
    capability: applyPeopleList,
    run: () => {
      record.agreedAt = model.count;
      model.count += 1;

      Object.assign(record, {
        left: left
          .filter(
            (place) =>
              model.places.includes(place) &&
              model.isHere(place) &&
              place.isYes &&
              !holds(place.role, "runs"),
          )
          .map((place) => place.name),
        moved: listed
          .filter(({ day, place }) => model.get(place.name)?.first !== day)
          .map(({ day, place }) => ({ first: day, name: place.name })),
      });

      return "ready";
    },
    sent: { left: left.map(({ id }) => id), listId },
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

  const touched = [...listed.added, ...listed.changed.map((one) => one.name)].flatMap(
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
