import {
  type PlayableLibraryLesson,
  type PlayableStepImage,
  type PlayableTeachingStep,
} from "../../lesson-player/playable-lesson";
import { type DraftPicture, type LessonDraft } from "./draft-contract";
import { type WrittenScreen, toWrittenScreens } from "./to-screens";

function toImage(picture: DraftPicture | undefined, alt = ""): PlayableStepImage | null {
  if (!picture) {
    return null;
  }

  const { clip, ...file } = picture;
  return { ...file, alt, ...(clip && { clip }) };
}

function toStep(
  { id, optionPictures, pictureId, ...screen }: WrittenScreen,
  { pictures, position }: { pictures: ReadonlyMap<string, DraftPicture>; position: number },
): PlayableTeachingStep {
  const shared = { citation: null, id, imagePending: false, marks: null, position, skillId: null };

  if (screen.kind === "explanation") {
    const { content } = screen;
    const alt = content.image?.alt;

    return {
      ...shared,
      content,
      image: pictureId ? toImage(pictures.get(pictureId), alt) : null,
      kind: "explanation",
    };
  }

  if (screen.kind === "activity") {
    return {
      ...shared,
      content: screen.content,
      image: null,
      kind: "activity",
      minTolerance: null,
      offersSolution: false,
      roundedAnswer: null,
    };
  }

  const { content } = screen;

  const options =
    content.variant === "guess"
      ? content.options.flatMap(({ id: optionId, picture }) => {
          const image = toImage(pictures.get(optionPictures[optionId] ?? ""), picture?.alt);
          return image ? [[optionId, image] as const] : [];
        })
      : [];

  return {
    ...shared,
    content,
    image: null,
    kind: "hook",
    ...(options.length > 0 && { optionPictures: Object.fromEntries(options) }),
  };
}

export function toPlayableLesson({
  draft,
  id,
  pictures,
}: {
  draft: LessonDraft;
  id: string;
  pictures: readonly DraftPicture[];
}): PlayableLibraryLesson {
  const byId = new Map(pictures.map((picture) => [picture.id, picture]));

  return {
    canDo: null,
    chapter: null,
    description: draft.title,
    id,
    language: draft.language,
    level: "beginner",
    skills: [],
    steps: toWrittenScreens(draft).map((screen, position) =>
      toStep(screen, { pictures: byId, position }),
    ),
    summary: null,
    targetLanguage: null,
    title: draft.title,
  };
}
