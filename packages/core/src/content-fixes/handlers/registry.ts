import { type TransactionClient } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { type CompanyProduct } from "../../companies/get-company-editor";
import { type FixScope } from "../_utils/fix-scope";
import { type Resolution, refuse } from "../_utils/resolved-change";
import { academyCourseHide, academyCourseSet, academyCourseShow } from "./academy-course";
import { organizationSet, productReleaseSet, productSet } from "./brand-rows";
import { brandTopicCreate, brandTopicRemoval, brandTopicSet } from "./brand-topics";
import { chapterArchive, courseArchive, lessonArchive } from "./company-content-archive";
import { courseCreate } from "./company-course";
import { documentArchive, documentCreate, documentSet } from "./company-documents";
import { buddyAnswerCreate, explanationCreate, questionCreate } from "./company-lesson-parts";
import { openingCreate, openingSet } from "./company-openings";
import { chapterCreate, lessonCreate } from "./company-outline";
import { brandPageSet, brandSiteSet } from "./company-page";
import { problemSet } from "./company-problems";
import { productArchive, productCreate } from "./company-products";
import {
  buddyAnswerRemoval,
  chapterMapRemoval,
  drawingRemoval,
  explanationRemoval,
} from "./company-removals";
import { courseCategories } from "./course-categories";
import { courseEditions, unlinkEdition } from "./course-editions";
import { courseOutline } from "./course-outline";
import { coursePublish, courseUnpublish } from "./course-publish";
import { courseRelease } from "./course-release";
import { blueprintSet, cutoffSet, weightsSet } from "./exam-facts";
import { examWordsSet } from "./exam-words";
import { type FixHandler } from "./fix-handler";
import { explanationsForget } from "./forget-explanations";
import { itemSet } from "./item-content";
import { itemReplace, itemRestore } from "./item-replace";
import { itemSetReplace, itemSetRestore } from "./item-set";
import { lessonIconRedraw, lessonIconRestoreDrawing, lessonIconSet } from "./lesson-icons";
import { lessonPlanSet } from "./lesson-plan";
import { lessonRewrite } from "./lesson-rewrite";
import { lessonSetDrawing } from "./lesson-screens/drawing-handler";
import { lessonSetScreens } from "./lesson-screens/handler";
import { lessonSentenceSet, lessonWordSet } from "./lesson-vocabulary";
import { levelTestSet } from "./level-test";
import { mindMapSet } from "./mind-map";
import { pageCourseOrder, pageProductOrder, pageTopicOrder } from "./page-orders";
import { stepAttachPicture, stepDetachPicture } from "./pictures";
import { explanationSet, itemRetire, itemUnretire } from "./practice";
import { productWordSet } from "./product-page";
import { productPictureSet } from "./product-picture";
import { pronunciationSet } from "./pronunciation";
import {
  officialItemSet,
  officialLessonSet,
  teachingPlanCorrect,
  writingTaskCorrect,
} from "./school-content";
import { stepSetOptions } from "./screen-options";
import { stepSet } from "./screens";
import { sharedGradeForget } from "./shared-grades";
import {
  lessonSourcesSet,
  sourceNoticeSet,
  sourceSet,
  stepCitationSet,
  stepSourcesSet,
} from "./shared-sources";
import { mediaAltSet, scenarioSet, skillSet, tutorAnswerSet } from "./shared-text";
import { standaloneMindMapSet } from "./standalone-mind-map";
import { examGraph, languageGraph } from "./structure-graphs";
import { chapterLessons, courseChapters } from "./structure-placements";
import { chapterSkills, lessonSkills, skillPrerequisites } from "./structure-skills";
import { chapterSet, courseSet, lessonSet } from "./text-rows";
import { sentenceMerge, wordMerge } from "./vocabulary-merge";
import {
  sentenceRestoreClip,
  sentenceRevoice,
  wordRestoreClip,
  wordRevoice,
} from "./vocabulary-revoice";
import { sentenceSet, wordSet } from "./vocabulary-rows";
import { findingsLeave, findingsTake } from "./website-findings";

/**
 * Every model and operation a content fix can change. Adding one is adding its handler here: its
 * proposal schema, `staff models` rules, checks, write, inverse and effects all live in it.
 */
export const FIX_HANDLERS = [
  skillSet,
  scenarioSet,
  tutorAnswerSet,
  mediaAltSet,
  blueprintSet,
  examWordsSet,
  cutoffSet,
  weightsSet,
  sourceSet,
  sourceNoticeSet,
  stepCitationSet,
  lessonSourcesSet,
  stepSourcesSet,
  mindMapSet,
  standaloneMindMapSet,
  lessonIconSet,
  lessonIconRedraw,
  lessonIconRestoreDrawing,
  itemSetReplace,
  itemSetRestore,
  courseSet,
  chapterSet,
  lessonSet,
  lessonPlanSet,
  lessonSetScreens,
  lessonSetDrawing,
  stepSet,
  stepDetachPicture,
  stepAttachPicture,
  explanationSet,
  sharedGradeForget,
  itemRetire,
  itemUnretire,
  itemSet,
  itemReplace,
  itemRestore,
  levelTestSet,
  wordSet,
  wordMerge,
  wordRevoice,
  pronunciationSet,
  lessonWordSet,
  sentenceSet,
  sentenceMerge,
  sentenceRevoice,
  lessonSentenceSet,
  stepSetOptions,
  courseChapters,
  chapterLessons,
  chapterSkills,
  lessonSkills,
  skillPrerequisites,
  examGraph,
  languageGraph,
  wordRestoreClip,
  sentenceRestoreClip,
  courseCategories,
  courseEditions,
  unlinkEdition,
  productSet,
  productReleaseSet,
  organizationSet,
  brandPageSet,
  brandSiteSet,
  productCreate,
  productArchive.archive,
  productArchive.restore,
  productPictureSet,
  courseRelease,
  lessonRewrite,
  courseCreate,
  courseArchive.archive,
  courseArchive.restore,
  chapterCreate,
  chapterArchive.archive,
  chapterArchive.restore,
  lessonCreate,
  lessonArchive.archive,
  lessonArchive.restore,
  documentCreate,
  documentSet,
  documentArchive.archive,
  documentArchive.restore,
  findingsTake,
  findingsLeave,
  openingCreate,
  openingSet,
  problemSet,
  academyCourseSet,
  academyCourseHide,
  academyCourseShow,
  coursePublish,
  courseUnpublish,
  courseOutline,
  brandTopicCreate,
  brandTopicSet,
  brandTopicRemoval.remove,
  brandTopicRemoval.putBack,
  pageCourseOrder,
  pageTopicOrder,
  pageProductOrder,
  productWordSet,
  buddyAnswerCreate,
  buddyAnswerRemoval.remove,
  buddyAnswerRemoval.putBack,
  explanationCreate,
  explanationRemoval.remove,
  explanationRemoval.putBack,
  explanationsForget,
  drawingRemoval.remove,
  drawingRemoval.putBack,
  chapterMapRemoval.remove,
  chapterMapRemoval.putBack,
  questionCreate,
  officialItemSet,
  officialLessonSet,
  teachingPlanCorrect,
  writingTaskCorrect,
] as const;

type FixableModels = ReadonlyMap<
  string,
  (Omit<NonNullable<FixHandler["proposal"]>, "company" | "teams"> & { operation: string })[]
>;

/** Whose list of what can change: staff's, a public page's or a team's. */
type Reader = CompanyProduct | "staff";

/** A public page and what's sold or asked there. A company that trains its people has none of it. */
const PUBLIC_PAGE_MODELS: ReadonlySet<string> = new Set([
  "BrandOpening",
  "BrandPage",
  "BrandProblem",
  "BrandSite",
  "Organization",
  "Product",
]);

/** What people type at work is never kept with a grade, so a company that trains its people has none to delete. */
const NEVER_KEPT_MODELS: ReadonlySet<string> = new Set(["SharedGrade"]);

function toReader(scope: FixScope): Reader {
  return scope.kind === "company" ? scope.product : "staff";
}

function describeOperation({ op, proposal }: FixHandler, reader: Reader) {
  if (!proposal) {
    return [];
  }

  const { company, teams, ...staff } = proposal;

  return [
    {
      ...staff,
      ...(reader !== "staff" && company),
      ...(reader === "teams" && teams),
      operation: op,
    },
  ];
}

function isOpenTo({ audience, model }: FixHandler, reader: Reader): boolean {
  if (reader === "staff") {
    return audience !== "company";
  }

  const isHidden = PUBLIC_PAGE_MODELS.has(model) || NEVER_KEPT_MODELS.has(model);
  return audience !== "staff" && !(reader === "teams" && isHidden);
}

function listFixableModels(reader: Reader): FixableModels {
  const open = FIX_HANDLERS.filter((handler: FixHandler) => isOpenTo(handler, reader));

  return new Map(
    [...new Set(open.map((handler) => handler.model))].map((model) => [
      model,
      open.flatMap((handler: FixHandler) =>
        handler.model === model ? describeOperation(handler, reader) : [],
      ),
    ]),
  );
}

/** What `pnpm zoonk staff models` tells an agent it may propose for each model. */
export const FIXABLE_MODELS = listFixableModels("staff");

/** What a company's team, or its AI, may change of its own. */
export const COMPANY_MODELS = {
  brands: listFixableModels("brands"),
  teams: listFixableModels("teams"),
} as const satisfies Record<CompanyProduct, FixableModels>;

export function findStoredHandler(change: { model: string; op: string }): FixHandler {
  const handler = FIX_HANDLERS.find(
    (candidate: FixHandler) => candidate.model === change.model && candidate.op === change.op,
  );

  if (!handler) {
    throw new Error(`No content fix handler for ${change.model} ${change.op}`);
  }

  return handler;
}

function describeOperations(model: string, scope: FixScope): string {
  const models = scope.kind === "staff" ? FIXABLE_MODELS : COMPANY_MODELS[scope.product];
  const operations = models.get(model)?.map((operation) => operation.operation) ?? [];

  if (operations.length > 0) {
    return `${model} takes ${operations.join(", ")}.`;
  }

  return scope.kind === "staff"
    ? `${model} isn't fixable. Run pnpm zoonk staff models to see what is.`
    : `${model} can't change here. You can change ${[...models.keys()].toSorted().join(", ")}.`;
}

/** A proposed change names its model and carries one operation's key, such as `set` or `retire`. */
export function prepareProposedChange(
  db: TransactionClient,
  change: unknown,
  scope: FixScope,
): Promise<Resolution<unknown>> {
  if (!isJsonObject(change) || typeof change.model !== "string") {
    return Promise.resolve(refuse("Each change is { model, id, <operation> }."));
  }

  const { model } = change;

  const handlers = FIX_HANDLERS.filter(
    (handler: FixHandler) =>
      handler.model === model &&
      isOpenTo(handler, toReader(scope)) &&
      handler.proposal &&
      handler.op in change,
  );

  const [handler] = handlers;

  if (!handler || handlers.length > 1) {
    return Promise.resolve(
      refuse(`A change carries one operation. ${describeOperations(model, scope)}`),
    );
  }

  return handler.propose(db, change, scope);
}
