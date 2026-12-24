import { randomUUID } from "node:crypto";
import { type JsonValue } from "@zoonk/db";

/** A JSON column's read type includes null, an invalid write value, so JSON columns take objects. */
export type FixtureAttrs<TModel, TJson extends keyof TModel = never> = Partial<
  Omit<TModel, TJson>
> &
  Partial<Record<TJson, object>>;

type WithJson<Attrs> = {
  [Key in keyof Attrs]: object extends NonNullable<Attrs[Key]>
    ? JsonValue | Extract<Attrs[Key], undefined>
    : Attrs[Key];
};

/** A fixture's attributes as Prisma takes them: each JSON column's object as JSON. */
export function jsonAttrs<Attrs extends object>(attrs: Attrs): WithJson<Attrs>;

export function jsonAttrs<Attrs extends object>(
  attrs: Attrs | undefined,
): WithJson<Attrs> | undefined;

export function jsonAttrs<Attrs extends object>(
  attrs: Attrs | undefined,
): WithJson<Attrs> | undefined {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- See `toJson` in @zoonk/db.
  return attrs as WithJson<Attrs> | undefined;
}

/** A unique run id per row keeps tests that filter by run independent. */
export function fixtureProvenance() {
  return {
    model: "test/fixture-model",
    promptVersion: "test-v1",
    runId: `test-run-${randomUUID()}`,
  };
}
