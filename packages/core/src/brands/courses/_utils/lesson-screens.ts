import { type LessonVisual, lessonVisualSchema } from "@zoonk/ai/tasks/visuals/visual-schema";
import {
  type AnswerExplanation,
  type ItemFormat,
  type StepKind,
  type TutorSharedAnswer,
  prisma,
  related,
} from "@zoonk/db";
import { type JsonObject, isJsonObject } from "@zoonk/utils/json";
import { OWN_FILES_WEB_PATH, toOwnFileUrl } from "@zoonk/utils/user-blobs";
import { toOriginId } from "../../../content-fixes/_utils/origin-id";
import { loadLessonIcons } from "../../../lesson-player/_utils/lesson-marks";
import { getScreenPicture } from "../../../lesson-player/picture-policy";
import { toTutorFigureView } from "../../../lesson-questions/figures/teaching-change-view";
import { type TutorFigureView } from "../../../lesson-questions/teaching-change-contract";
import { COMPANY_WRITER } from "../../../library/courses/whole-course";
import { type LessonIcon } from "../../../library/icons/lesson-icon-contract";
import { CURRENT_STEPS } from "../../../library/lessons/lesson-versions";
import { readSavedStepMarks } from "../../../library/marks/step-marks";
import {
  CITED_SOURCE,
  type SourceCitation,
  toSourceCitation,
} from "../../../library/sources/source-citation";
import { type SavedAnswer } from "../saved-answer";
import { splitExplanations } from "./own-explanations";
import { type ScreenBeside, readBeside } from "./screen-beside";

type LessonPicture = { alt: string; id: string; url: string };

export type LessonScreen = {
  beside: ScreenBeside;
  content: JsonObject;
  /** What the buddy drew here because someone asked. */
  drawings: TutorFigureView[];
  /** Explanations our AI wrote here for answers people typed, which nobody at the company reads. */
  hiddenExplanations: number;
  icon: LessonIcon | null;
  id: string;
  /** People type the answer, so a wrong one can be explained. */
  isTyped: boolean;
  /** What the screen goes by in every version of the lesson, so what someone wrote over it finds it. */
  key: string;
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

/** What the team wrote for a wrong answer, and how many our AI wrote for what people typed. */
export function toExplanations(rows: readonly AnswerExplanation[]) {
  const { hiddenExplanations, own } = splitExplanations(rows);

  return {
    hiddenExplanations,
    savedAnswers: own.map(({ explanation, normalizedAnswer }): SavedAnswer => ({
      asked: { kind: "answer", words: normalizedAnswer },
      isOwn: true,
      text: explanation,
    })),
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
  return prisma.orm.public.Step.where({ lessonId, ...CURRENT_STEPS })
    .include("answerExplanations", (rows) => rows.orderBy((row) => row.id.asc()))
    .include("item", (item) => item.select("format"))
    .include("mediaAsset", (picture) => picture.select("id", "url"))
    .include("optionPictures", (pictures) =>
      pictures.include("mediaAsset", (picture) => picture.select("url")),
    )
    .include("sharedTutorAnswers", (rows) => rows.orderBy((row) => row.id.asc()))
    .include("source", (source) => source.select(...CITED_SOURCE))
    .include("tutorFigures", (rows) =>
      rows.where({ status: "ready" }).orderBy((row) => row.id.asc()),
    )
    .orderBy((step) => step.position.asc())
    .all();
}

type EditedStep = Awaited<ReturnType<typeof findEditedSteps>>[number];

function toScreen(step: EditedStep, icons: ReadonlyMap<string, LessonIcon>): LessonScreen {
  const { id, item, kind, mediaAsset, source } = step;
  const iconId = readSavedStepMarks(step.marks)?.iconId;
  const { hiddenExplanations, savedAnswers } = toExplanations(step.answerExplanations);

  return {
    beside: readBeside(step),
    content: toContent(step.content),
    drawings: step.tutorFigures.flatMap((figure) => toTutorFigureView(figure) ?? []),
    hiddenExplanations,
    icon: (iconId && icons.get(iconId)) || null,
    id,
    isTyped: kind === "typedAnswer" || (item !== null && isTypedFormat(item.format)),
    key: toOriginId(step),
    kind,
    optionPictures: Object.fromEntries(
      step.optionPictures.map((picture) => [
        picture.optionId,
        toWebFile(related(picture.mediaAsset).url),
      ]),
    ),
    picture: mediaAsset && {
      alt: getScreenPicture(step)?.alt ?? "",
      id: mediaAsset.id,
      url: toWebFile(mediaAsset.url),
    },
    savedAnswers: [
      ...step.sharedTutorAnswers.map((answer) => toBuddyAnswer(answer)),
      ...savedAnswers,
    ],
    source: source && toSourceCitation(source),
    visual: readVisual(step.content),
  };
}

export async function toScreens(steps: readonly EditedStep[]): Promise<LessonScreen[]> {
  const icons = await loadLessonIcons(
    steps.flatMap(({ marks }) => readSavedStepMarks(marks)?.iconId ?? []),
  );

  return steps.map((step) => toScreen(step, icons));
}
