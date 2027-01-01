import { isUuid } from "@zoonk/utils/uuid";

type Value = string | string[] | undefined;

const DAY = /^\d{4}-\d{2}-\d{2}$/u;

/** An id from the address, or nothing when it isn't one. */
export function readId(value: Value): string | undefined {
  return typeof value === "string" && isUuid(value) ? value : undefined;
}

export function readDay(value: Value): string | undefined {
  return typeof value === "string" && DAY.test(value) && !Number.isNaN(Date.parse(value))
    ? value
    : undefined;
}

export function readPlanPlace(query: { day?: Value; grade?: Value; slot?: Value }) {
  return {
    day: readDay(query.day),
    gradeKey: typeof query.grade === "string" ? query.grade : undefined,
    slot: Number(query.slot) || undefined,
  };
}

export function readGiveTo(query: { day?: Value; for?: Value }) {
  const asked = query.for;
  const ids = typeof asked === "string" ? asked.split(",") : [];
  const personIds =
    asked === undefined
      ? []
      : ids.length > 0 && ids.every((id) => isUuid(id))
        ? [...new Set(ids)]
        : ["pick"];

  return { dueOn: query.day === "any" ? null : readDay(query.day), personIds };
}
