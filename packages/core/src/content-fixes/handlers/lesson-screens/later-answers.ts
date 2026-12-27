import { type TransactionClient } from "@zoonk/db";
import { COMPANY_WRITER } from "../../../library/courses/whole-course";
import { type AnswerRow, keyOf, readAnswerRows } from "./said-answers";
import { type ScreenSnapshot, type StoredScreens } from "./schema";

type Restores = NonNullable<StoredScreens["restores"]>;
type Place = Restores["places"][number];

/** The screen each one of a new version took the place of, in order. */
export function listPlaces({ after, before, from, proposal, restores }: StoredScreens): Place[] {
  return after.screens.map(({ provenance }, index) => {
    const entry = proposal?.screens[index];
    const kept = entry && "id" in entry ? entry.id : null;
    const back = restores?.places.findIndex(({ id }) => id === restores.ids[index]);
    const undone = back === undefined ? undefined : before.screens[back]?.id;

    const was = proposal ? kept : (from?.[index] ?? undone);

    return { id: was ?? null, isSame: provenance !== null };
  });
}

type Rows = readonly AnswerRow[];

/** Each thing people get back on a screen that isn't as the undone change left it. */
function findLater({
  now,
  place: { id: was, isSame },
  rows,
  said,
}: {
  now: string;
  place: Place;
  rows: Rows;
  said: Restores["said"];
}) {
  const on = (screenId: string | null) =>
    new Map(
      rows
        .filter((row) => row.screenId === screenId)
        .map((row) => [keyOf("", row.asked), row] as const),
    );

  const [originals, current] = [on(was), on(now)];
  const wrote = new Map(said.map((line) => [keyOf("", line.asked), line]));

  return [...new Set([...originals.keys(), ...current.keys(), ...wrote.keys()])].flatMap((key) => {
    const [original, is, written] = [originals.get(key), current.get(key), wrote.get(key)];
    const isKept = original && (isSame || original.model === COMPANY_WRITER);
    const kept = isKept ? original.text : null;
    const left = written ? written.after : kept;
    // What a model of ours answered since goes with the words it was about.
    const says = is && is.model !== COMPANY_WRITER ? left : (is?.text ?? null);
    const asked = (is ?? original ?? written)?.asked;

    return asked && says !== left ? [{ asked, says }] : [];
  });
}

/**
 * What someone wrote or took out of what people get back since a lesson got the version an undo
 * replaces. It goes on with each screen that comes back, and is lost with one that goes.
 */
export async function readLaterAnswers(
  db: TransactionClient,
  {
    before,
    restores: { dropped, ids, places, said },
    screens,
  }: {
    /** The lesson as it is. */
    before: ScreenSnapshot;
    restores: Restores;
    /** The screens that come back, in the order of `ids`. */
    screens: readonly { id: string }[];
  },
): Promise<{ dropped: string[]; isLost: boolean; said: NonNullable<StoredScreens["said"]> }> {
  const stepIds = [...before.screens.map(({ id }) => id), ...ids];

  const [rows, drawings] = await Promise.all([
    readAnswerRows(db, stepIds),
    db.query.tutorFigures.findMany({
      columns: { form: true, id: true, stepId: true },
      where: { status: "ready", stepId: { in: [...stepIds] } },
    }),
  ]);

  const later = before.screens.flatMap(({ id: now }, index) => {
    const place = places[index] ?? { id: null, isSame: false };
    const written = said.filter((line) => line.place === index);
    const lines = findLater({ now, place, rows, said: written });
    const back = screens[ids.indexOf(place.id ?? "")]?.id ?? null;

    return lines.map((line) => ({ ...line, back }));
  });

  const gone = drawings.filter(({ form, id, stepId }) => {
    const index = places.findIndex((place) => place.id === stepId && place.isSame);
    const now = before.screens[index]?.id;

    return (
      now !== undefined &&
      !dropped.includes(id) &&
      !drawings.some((drawing) => drawing.stepId === now && drawing.form === form)
    );
  });

  return {
    dropped: gone.map(({ id }) => id),
    isLost: later.some(({ back, says }) => back === null && says !== null),
    said: later.flatMap(({ asked, back, says }) =>
      back === null ? [] : [{ after: says, asked, before: says, screenId: back }],
    ),
  };
}
