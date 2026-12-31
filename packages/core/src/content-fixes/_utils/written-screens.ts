import { type StoredChange } from "../contract";
import { type Attached, type StoredScreens } from "../handlers/lesson-screens/schema";

export function listAttached(changes: readonly StoredChange[]): Attached[] {
  return changes.flatMap((change) =>
    listWrittenScreens(change).flatMap(({ screens }) => screens.attached ?? []),
  );
}

/** A new picture that a screen shows only a part of, though anyone could open the rest. */
export function findFramedPicture(changes: readonly StoredChange[]): string | null {
  const framed = changes
    .flatMap((change) => listWrittenScreens(change))
    .flatMap(({ screens: { after, attached = [] } }) =>
      after.screens.filter(
        ({ content, mediaAssetId }) =>
          Boolean(content.frame) && attached.some(({ id }) => id === mediaAssetId),
      ),
    );

  return framed[0]?.mediaAssetId ?? null;
}

type Written = { screens: StoredScreens; title: string | null };

function listWrittenScreens(change: StoredChange): Written[] {
  if (change.op === "setScreens") {
    return [{ screens: change, title: null }];
  }

  if (change.op !== "create") {
    return [];
  }

  const lessons =
    (change.model === "Course" && change.row.chapters.flatMap((chapter) => chapter.lessons)) ||
    (change.model === "Chapter" && change.row.lessons) ||
    (change.model === "Lesson" && [change.row]) ||
    [];

  return lessons.flatMap(({ title, written }) => (written ? [{ screens: written, title }] : []));
}
