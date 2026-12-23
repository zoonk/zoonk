import { type LessonVisual, lessonVisualSchema } from "@zoonk/ai/tasks/visuals/visual-schema";
import {
  type AnswerExplanation,
  type ItemFormat,
  type StepKind,
  type TutorSharedAnswer,
  prisma,
} from "@zoonk/db";
import { type JsonObject, isJsonObject } from "@zoonk/utils/json";
import { OWN_FILES_WEB_PATH, toOwnFileUrl } from "@zoonk/utils/user-blobs";
import { loadLessonIcons } from "../../../lesson-player/_utils/lesson-marks";
import { getScreenPicture } from "../../../lesson-player/picture-policy";
import { toTutorFigureView } from "../../../lesson-questions/figures/teaching-change-view";
import { type TutorFigureView } from "../../../lesson-questions/teaching-change-contract";
import { COMPANY_WRITER } from "../../../library/courses/whole-course";
import { type LessonIcon } from "../../../library/icons/lesson-icon-contract";
import { CURRENT_STEPS } from "../../../library/lessons/lesson-versions";
import { readSavedStepMarks } from "../../../library/marks/step-marks";
import {
  type SourceCitation,
  citedSourceSelect,
  toSourceCitation,
} from "../../../library/sources/source-citation";
import { type SavedAnswer } from "../saved-answer";
import { type ScreenBeside, readBeside } from "./screen-beside";

type LessonPicture = { alt: string; id: string; url: string };

export type LessonScreen = {
  beside: ScreenBeside;
  content: JsonObject;
  /** What the buddy drew here because someone asked. */
  drawings: TutorFigureView[];
  /** What this screen's id was in earlier versions of the lesson. */
  earlierIds: string[];
  icon: LessonIcon | null;
  id: string;
  /** People type the answer, so a wrong one can be explained. */
  isTyped: boolean;
  kind: StepKind;
  /** What each answer shows, by its id, in a question whose answers are pictures. */
  optionPictures: Record<string, string>;
  picture: LessonPicture | null;
  savedAnswers: SavedAnswer[];
  source: SourceCitation | null;
  /** The chart, map or timeline it draws, which only our AI makes. */
  visual: LessonVisual | null;
};

const TYPED: ReadonlySet<ItemFormat> = new Set(["numeric", "typed"]);

export function isTypedFormat(format: ItemFormat): boolean {
  return TYPED.has(format);
}

/** A team's own pictures open only through our server, which checks who asks. */
export function toWebFile(url: string): string {
  return toOwnFileUrl({ baseUrl: OWN_FILES_WEB_PATH, url });
}

export function toContent(content: unknown): JsonObject {
  return isJsonObject(content) ? content : {};
}

export function toExplained({
  explanation,
  model,
  normalizedAnswer,
}: AnswerExplanation): SavedAnswer {
  return {
    asked: { kind: "answer", words: normalizedAnswer },
    isOwn: model === COMPANY_WRITER,
    text: explanation,
  };
}

function toBuddyAnswer({ answer, model, suggestion }: TutorSharedAnswer): SavedAnswer {
  return { asked: { kind: "buddy", suggestion }, isOwn: model === COMPANY_WRITER, text: answer };
}

function readVisual(content: unknown): LessonVisual | null {
  const visual = lessonVisualSchema.safeParse(toContent(content).visual);
  return visual.success ? visual.data : null;
}

/** A lesson's screens now, with what people read and get back on each. */
export function findEditedSteps(lessonId: string) {
  return prisma.step.findMany({
    include: {
      answerExplanations: { orderBy: { id: "asc" } },
      item: { select: { format: true } },
      mediaAsset: { select: { id: true, url: true } },
      optionPictures: { include: { mediaAsset: { select: { url: true } } } },
      sharedTutorAnswers: { orderBy: { id: "asc" } },
      source: { select: citedSourceSelect },
      tutorFigures: { orderBy: { id: "asc" }, where: { status: "ready" } },
    },
    orderBy: { position: "asc" },
    where: { lessonId, ...CURRENT_STEPS },
  });
}

type EditedStep = Awaited<ReturnType<typeof findEditedSteps>>[number];

function toScreen({
  earlier,
  icons,
  step,
}: {
  earlier: ReadonlyMap<string, string[]>;
  icons: ReadonlyMap<string, LessonIcon>;
  step: EditedStep;
}): LessonScreen {
  const { id, item, kind, mediaAsset, source } = step;
  const iconId = readSavedStepMarks(step.marks)?.iconId;

  return {
    beside: readBeside(step),
    content: toContent(step.content),
    drawings: step.tutorFigures.flatMap((figure) => toTutorFigureView(figure) ?? []),
    earlierIds: earlier.get(id) ?? [],
    icon: (iconId && icons.get(iconId)) || null,
    id,
    isTyped: kind === "typedAnswer" || (item !== null && isTypedFormat(item.format)),
    kind,
    optionPictures: Object.fromEntries(
      step.optionPictures.map((picture) => [picture.optionId, toWebFile(picture.mediaAsset.url)]),
    ),
    picture: mediaAsset && {
      alt: getScreenPicture(step)?.alt ?? "",
      id: mediaAsset.id,
      url: toWebFile(mediaAsset.url),
    },
    savedAnswers: [
      ...step.sharedTutorAnswers.map((answer) => toBuddyAnswer(answer)),
      ...step.answerExplanations.map((answer) => toExplained(answer)),
    ],
    source: source && toSourceCitation(source),
    visual: readVisual(step.content),
  };
}

export async function toScreens({
  earlier,
  steps,
}: {
  earlier: ReadonlyMap<string, string[]>;
  steps: readonly EditedStep[];
}): Promise<LessonScreen[]> {
  const icons = await loadLessonIcons(
    steps.flatMap(({ marks }) => readSavedStepMarks(marks)?.iconId ?? []),
  );

  return steps.map((step) => toScreen({ earlier, icons, step }));
}
