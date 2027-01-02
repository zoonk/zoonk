import { randomUUID } from "node:crypto";
import { expect } from "vitest";
import { type TeamsCapability } from "../../access/define-teams-capability";
import { after } from "../model-calendar";
import { type Life, saidOf } from "./life";
import { type Said } from "./life-model";
import { type Place, type Role } from "./life-people";

export const toDay = ({ model }: Life, days: number | null) =>
  days === null ? null : after(model.today, days);

/** Asked for real, and then of the model: both answer the same. */
export async function press(
  { model, world }: Life,
  {
    by,
    capability,
    isSettled = true,
    need = "runs",
    run,
    sent,
  }: {
    by: string;
    capability: TeamsCapability;
    isSettled?: boolean;
    need?: Role;
    run: (actor: Place) => Said;
    sent: object;
  },
) {
  const answer = model.works(by)
    ? await world.press(by, capability, sent)
    : { status: "unauthorized" as const };

  const said = model.press(by, { isSettled, need }, run);

  expect({ capability: capability.name, said: saidOf(answer) }).toStrictEqual({
    capability: capability.name,
    said,
  });

  return answer.status === "ready" ? answer.data : null;
}

export async function nameIds({ model, world }: Life): Promise<void> {
  for (const place of model.places.filter(({ id }) => id === "")) {
    // oxlint-disable-next-line no-await-in-loop -- A few, and only once each.
    place.id = await world.findId(place.name);
  }
}

/** Somebody who never was has an id nobody knows. */
export const idOf = ({ model }: Life, who: string) => model.get(who)?.id ?? randomUUID();

/** Whoever isn't there anymore is as somebody who never was. */
export function findToChange({ model }: Life, who: string, actor: Place): Place | Said {
  const place = model.places.find((one) => one.name === who && model.isHere(one));

  if (!place) {
    return "notFound";
  }

  return place.role === "owns" && actor.role !== "owns" ? "refused" : place;
}

export const isLastOwner = ({ model }: Life, place: Place) =>
  place.role === "owns" && !model.hasOtherOwner(place);
