import "server-only";
import { isUuid } from "@zoonk/utils/uuid";
import { cacheTag } from "next/cache";
import { type z } from "zod";
import { type PrivateArea, type SchoolArea, isPrivateArea } from "./areas";
import {
  type ChangeCapability,
  type ListCapability,
  type SchoolCapability,
  type SeeCapability,
} from "./define-school-capability";
import { getSchoolReader, readSchoolReader } from "./reader";
import { checkChange, runChange } from "./run-change";
import { runRead } from "./run-read";
import { type Outcome, type SchoolAnswer } from "./school-answer";
import { getOwnWorkTag, getSchoolTag } from "./school-tags";

function typed<Output extends z.ZodType>(
  _capability: { output: Output },
  outcome: Outcome,
): SchoolAnswer<z.output<Output>> {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The capability's own `output` parsed it.
  return outcome as SchoolAnswer<z.output<Output>>;
}

type Readable<Area extends SchoolArea, Input extends z.ZodObject, Output extends z.ZodType> =
  | ListCapability<Area, Input, Output>
  | SeeCapability<Area, Input, Output>;

/**
 * Reads for a page. Export a function of your own with `"use cache: private"` that takes plain values and
 * calls this, so the page can be ready before the tap. It tags itself.
 */
export async function askSchool<
  Area extends Exclude<SchoolArea, PrivateArea>,
  Input extends z.ZodObject,
  Output extends z.ZodType,
>(
  capability: Readable<Area, Input, Output>,
  sent: z.input<Input>,
): Promise<SchoolAnswer<z.output<Output>>> {
  const reader = await getSchoolReader();

  if (!reader) {
    return { status: "signedOut" };
  }

  if (isPrivateArea(capability.area)) {
    throw new TypeError(`${capability.name} is private: open it with openSchoolRecord.`);
  }

  reader.schools.forEach(({ id }) => {
    cacheTag(getSchoolTag({ area: capability.area, schoolId: id }));
  });

  if (reader.caller.kind === "student") {
    cacheTag(...reader.caller.places.map(({ personId }) => getOwnWorkTag(personId)));
  }

  return typed(capability, await runRead({ capability, reader, sent }));
}

/** The same read for an action, which asks once and keeps nothing: what a change would do, before it's made. */
export async function askSchoolNow<
  Area extends Exclude<SchoolArea, PrivateArea>,
  Input extends z.ZodObject,
  Output extends z.ZodType,
>(
  capability: Readable<Area, Input, Output>,
  sent: z.input<Input>,
): Promise<SchoolAnswer<z.output<Output>>> {
  const reader = await readSchoolReader();

  return reader
    ? typed(capability, await runRead({ capability, reader, sent }))
    : { status: "signedOut" };
}

/**
 * A number a page shows as it is this second and never keeps, for one that names nobody. Who is asking is what
 * this same request already read, and what they may do is read again beside the number.
 */
export async function countSchoolNow<Input extends z.ZodObject, Output extends z.ZodType>(
  capability: SeeCapability<SchoolArea, Input, Output>,
  sent: z.input<Input>,
): Promise<SchoolAnswer<z.output<Output>>> {
  const reader = await getSchoolReader();

  if (!reader) {
    return { status: "signedOut" };
  }

  const { caller, schools } = reader;
  return typed(capability, await runRead({ capability, reader: { caller, schools }, sent }));
}

/**
 * Opens what few may read: health, custody, who asked for someone. Every opening is in the
 * history, so it's called from an action the person took, never from a page that may be fetched ahead.
 */
export async function openSchoolRecord<
  Area extends PrivateArea,
  Input extends z.ZodObject,
  Output extends z.ZodType,
>(
  capability: Readable<Area, Input, Output>,
  sent: z.input<Input>,
): Promise<SchoolAnswer<z.output<Output>>> {
  const reader = await readSchoolReader();

  return reader
    ? typed(capability, await runRead({ capability, reader, sent }))
    : { status: "signedOut" };
}

/** Makes a change. `key` is the device's own, so sending it twice saves it once. */
export async function changeSchool<
  Area extends SchoolArea,
  Input extends z.ZodObject,
  Output extends z.ZodType,
>(
  capability: ChangeCapability<Area, Input, Output>,
  sent: z.input<Input>,
  { key }: { key?: string } = {},
): Promise<SchoolAnswer<z.output<Output>>> {
  if (key !== undefined && !isUuid(key)) {
    return { message: "A change's key is a UUID.", status: "invalid" };
  }

  const reader = await readSchoolReader();

  return reader
    ? typed(capability, await runChange({ capability, key, reader, sent }))
    : { status: "signedOut" };
}

/** Whether they may make it, before storing a file it will name. Nothing is changed or written down. */
export async function mayChangeSchool<Input extends z.ZodObject>(
  capability: ChangeCapability<SchoolArea, Input>,
  sent: z.input<Input>,
): Promise<SchoolAnswer<{ schoolId: string }>> {
  const reader = await readSchoolReader();
  return reader ? checkChange({ capability, reader, sent }) : { status: "signedOut" };
}

/** The same runner for one picked by name, as the API, the search box and the permission test do. */
export async function runSchoolCapability({
  capability,
  key,
  sent,
}: {
  capability: SchoolCapability;
  key?: string;
  sent: unknown;
}): Promise<Outcome> {
  const reader = await readSchoolReader();

  if (!reader) {
    return { status: "signedOut" };
  }

  return capability.action === "change"
    ? runChange({ capability, key, reader, sent })
    : runRead({ capability, reader, sent });
}
