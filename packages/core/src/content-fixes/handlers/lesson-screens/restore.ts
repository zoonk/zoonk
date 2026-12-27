import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { type TransactionClient } from "@zoonk/db";
import { type FixScope } from "../../_utils/fix-scope";
import { toOriginId } from "../../_utils/origin-id";
import { listPlaces, readLaterAnswers } from "./later-answers";
import { checkScreenReferences } from "./references";
import { type Written } from "./resolve-screens";
import { type ScreenSnapshot, type StoredScreens } from "./schema";
import { type ScreenLesson } from "./snapshot";

/**
 * What a lesson says, whichever version says it: undoing a later change puts the same screens back
 * as new rows, and the change before it can still be undone.
 */
function whatItSays({ version: _version, screens, ...lesson }: ScreenSnapshot) {
  return {
    ...lesson,
    screens: screens.map(
      ({ id: _id, originId: _originId, provenance: _provenance, ...screen }) => screen,
    ),
  };
}

/** Puts back the screens a change replaced; none, when it wrote a lesson nobody had written. */
export async function resolveRestore(
  db: TransactionClient,
  {
    allocated,
    lesson,
    proposed: { id, restore },
    scope,
    version,
  }: {
    allocated?: StoredScreens;
    lesson: ScreenLesson & { teamOnly: boolean };
    proposed: { id: string; restore: StoredScreens };
    scope: FixScope;
    version: number;
  },
): Promise<{ problems: string[]; written: Written }> {
  const { before } = lesson;

  const isSame = isDeepStrictEqual(whatItSays(before), whatItSays(restore.after));

  const restores = allocated?.restores ?? {
    dropped: restore.droppedDrawings ?? [],
    ids: restore.before.screens.map((screen) => screen.id),
    places: listPlaces(restore),
    said: (restore.said ?? []).map(({ after, asked, screenId }) => ({
      after,
      asked,
      place: restore.after.screens.findIndex((screen) => screen.id === screenId),
    })),
  };

  const screens = restore.before.screens.map((row, index) => ({
    ...row,
    id: allocated?.after.screens[index]?.id ?? randomUUID(),
    originId: toOriginId(row),
  }));

  const later = isSame
    ? await readLaterAnswers(db, { before, restores, screens })
    : { dropped: [], isLost: false, said: [] };

  const problems = [
    !isSame &&
      "version: the lesson changed after approval. Review its current screens before reverting.",
    later.isLost && "screens: someone wrote what people get back on a screen this takes away.",
  ].filter((problem) => problem !== false);

  const written: Written = {
    after: {
      ...restore.before,
      screens,
      // Without screens it's a lesson nobody wrote, as it's read back.
      version: restore.before.screens.length > 0 ? version : 0,
    },
    effects: [],
    id,
    media: [],
    model: "Lesson",
    newItems: [],
    op: "setScreens",
    proposal: null,
    restores,
    ...(later.dropped.length > 0 && { droppedDrawings: later.dropped }),
    ...(later.said.length > 0 && { said: later.said }),
  };

  await checkScreenReferences(db, {
    ...written,
    before,
    problems,
    scope,
    teamOnly: lesson.teamOnly,
  });

  return { problems, written };
}
