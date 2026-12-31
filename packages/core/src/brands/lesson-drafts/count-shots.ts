import { type LessonDraft } from "./draft-contract";

/** How many pictures a lesson still waits for, which only its team can take. */
export function countShots({ screens }: Pick<LessonDraft, "screens">): number {
  return screens.reduce((sum, screen) => {
    if (screen.type === "picture") {
      return sum + Number(!screen.pictureId);
    }

    return screen.type === "which"
      ? sum + screen.options.filter(({ pictureId }) => !pictureId).length
      : sum;
  }, 0);
}
