import { AdminJson } from "@/components/admin-json";
import { type ContentFixDetail, rowKeyOf } from "@/data/content-fixes/get-content-fix";
import { type StoredChange } from "@zoonk/core/content-fixes/contract";
import { stepMarksKey } from "@zoonk/core/content-fixes/media-schema";
import { connection } from "next/server";
import { CollectionChange } from "./content-fix-collection";
import { FixMarks } from "./content-fix-marks";
import { LibraryPicture, type ReviewPictures } from "./content-fix-media-item";
import { PlanChange } from "./content-fix-plan";
import { Restored } from "./content-fix-restored";
import { ScreenListChange } from "./content-fix-screens";
import { type FieldChange, FieldChanges, type Names } from "./content-fix-values";

/** A lesson's plan and screen list each have their own view; every other change reads as fields. */
type FieldsChange = Exclude<StoredChange, { op: "setPlan" | "setScreens" }>;

const MODEL_LABELS: Record<StoredChange["model"], string> = {
  AnswerExplanation: "Answer explanation",
  BrandDocument: "Document",
  BrandOpening: "Job opening",
  BrandPage: "Brand page",
  BrandProblem: "Problem",
  BrandSite: "Brand page settings",
  Chapter: "Chapter",
  ChapterMindMap: "Chapter mind map",
  ConversationScenario: "Conversation scenario",
  Course: "Course",
  ExamBlueprint: "Exam blueprint",
  ExamBlueprintWords: "Exam words",
  ExamCourseWeights: "Exam course weights",
  ExamSkillGraph: "Exam skill graph",
  Item: "Practice question",
  ItemSet: "Question set",
  LanguageLevelTest: "Level test",
  LanguageSkillGraph: "Language skill graph",
  Lesson: "Lesson",
  LessonSentence: "Lesson sentence",
  LessonSource: "Lesson citations",
  LessonWord: "Lesson word",
  MediaAsset: "Media asset",
  MindMap: "Topic mind map",
  Organization: "Brand",
  Product: "Product",
  ProductRelease: "Product release",
  Sentence: "Sentence",
  Skill: "Skill",
  Source: "Source",
  SourceChangeNotice: "Source notice",
  Step: "Screen",
  StepSource: "Screen citations",
  TargetCutoff: "Target cutoff",
  TutorFigure: "Tutor drawing",
  TutorSharedAnswer: "Shared tutor answer",
  Word: "Word",
  WordPronunciation: "Pronunciation guide",
};

function ChangeBody({
  change,
  compact,
  names,
  pictures,
}: {
  change: FieldsChange;
  compact: boolean;
  names: Names;
  pictures: ReviewPictures;
}) {
  if (change.op === "mergeInto") {
    return (
      <p className="text-sm">
        Merges “{change.sourceText}” into “{change.targetText}” and deletes the Latin row. This
        merge is permanent.
      </p>
    );
  }

  if (isCompanyChange(change)) {
    return <CompanyRowChange change={change} />;
  }

  return change.model === "ItemSet" ? (
    <ItemSetChange change={change} />
  ) : (
    <OperationChange change={change} compact={compact} names={names} pictures={pictures} />
  );
}

/** Only a company proposes these, and it reviews them itself; staff meet one in a company's history. */
type CompanyChange = Extract<
  StoredChange,
  | { op: "archive" | "create" | "forget" | "moveToRelease" | "putBack" | "remove" | "rewrite" }
  | { state: unknown }
>;

const COMPANY_OPS: ReadonlySet<string> = new Set([
  "archive",
  "create",
  "forget",
  "moveToRelease",
  "putBack",
  "remove",
  "rewrite",
]);

function isCompanyChange(change: FieldsChange): change is CompanyChange {
  return COMPANY_OPS.has(change.op) || "state" in change;
}

function CompanyRowChange({ change }: { change: CompanyChange }) {
  if (change.op === "create") {
    return <AdminJson label="Added" value={change.row} />;
  }

  if (change.op === "remove") {
    return <AdminJson label="Removed" value={change.row} />;
  }

  if (change.op === "putBack") {
    return <AdminJson label="Put back" value={change.row} />;
  }

  if (change.op === "forget") {
    return <p className="text-sm">Deletes our AI’s explanations here of answers people typed.</p>;
  }

  if (change.op === "moveToRelease") {
    return <p className="text-sm">Moves this course to {change.comparison.release}.</p>;
  }

  if (change.op === "rewrite") {
    return <p className="text-sm">Writes this lesson again. {change.why}</p>;
  }

  return (
    <p className="text-sm">
      {change.op === "archive"
        ? "Takes this out of the company’s page and lists."
        : "Puts this back where the company had it."}
    </p>
  );
}

function ItemSetChange({ change }: { change: Extract<StoredChange, { model: "ItemSet" }> }) {
  return (
    <>
      <p>
        {change.op === "replace"
          ? "Replaces the whole set for future practice; open sessions keep their copy."
          : "Restores the original set for future practice."}
      </p>
      <AdminJson label="Before" value={change.before} />
      <AdminJson label="After" value={change.after} />
    </>
  );
}

function OperationChange({
  change,
  compact,
  names,
  pictures,
}: {
  change: Exclude<FieldsChange, CompanyChange | { model: "ItemSet" } | { op: "mergeInto" }>;
  compact: boolean;
  names: Names;
  pictures: ReviewPictures;
}) {
  const fieldChanges = (fields: readonly FieldChange[]) =>
    fields.map((field) => (
      <FieldChanges
        compact={compact}
        field={field}
        key={field.field}
        model={change.model}
        names={names}
      />
    ));

  switch (change.op) {
    case "setChapters":
    case "setLessons":
    case "setSkills":
    case "setPrerequisites":
      return change.fields.map((field) => (
        <CollectionChange
          field={field}
          isOrdered={change.op === "setChapters" || change.op === "setLessons"}
          key={field.field}
          names={names}
        />
      ));
    case "linkEdition":
    case "unlinkEdition":
    case "setCategories":
    case "setGraph":
    case "setOptions":
    case "setCitation":
      return fieldChanges(change.fields);
    case "set":
      return (
        <>
          {fieldChanges(change.fields)}
          <Restored change={change} />
        </>
      );
    case "replace":
      return (
        <>
          <p className="text-sm">
            Retires this question and asks a corrected copy with these changes.
          </p>
          {fieldChanges(change.fields)}
        </>
      );
    case "restore":
      return (
        <p className="text-sm">
          Puts this question back in new practice and retires the corrected copy that replaced it.
        </p>
      );
    case "retire":
      return <p className="text-sm">Takes this question out of new practice.</p>;
    case "unretire":
      return <p className="text-sm">Puts this question back in new practice.</p>;
    case "revoice":
      return <p className="text-sm">Records a new clip of “{change.text}”.</p>;
    case "restoreClip":
      return <Restored change={change} />;
    case "detachPicture":
      return (
        <>
          <p className="text-sm">
            Takes the picture off this screen. Other screens that show it keep it.
          </p>
          <LibraryPicture mediaAssetId={change.mediaAssetId} pictures={pictures} />
        </>
      );
    case "attachPicture":
      return (
        <>
          <p className="text-sm">Puts the picture back on this screen.</p>
          <LibraryPicture mediaAssetId={change.mediaAssetId} pictures={pictures} />
        </>
      );
    default:
      return change satisfies never;
  }
}

/**
 * jsdiff reads the clock for its time limit, which Next.js refuses while it prerenders a prefetch.
 * `compact` shows only the values that change, without each JSON field's whole before and after.
 */
export async function ContentFixChanges({
  compact = false,
  fix,
}: {
  compact?: boolean;
  fix: Pick<
    ContentFixDetail,
    "changes" | "location" | "media" | "names" | "pictures" | "rowLabels"
  >;
}) {
  await connection();

  const media = new Map(fix.media.map((item) => [item.need.key, item]));
  const lang = fix.location.targetLanguage ?? fix.location.language ?? undefined;

  return (
    <ul className="flex flex-col gap-8">
      {fix.changes.map((change) => {
        const key = `${rowKeyOf(change)}:${change.op}`;

        if (change.op === "setScreens") {
          return (
            <ScreenListChange
              change={change}
              key={key}
              lang={lang}
              media={media}
              pictures={fix.pictures}
            />
          );
        }

        if (change.op === "setPlan") {
          return <PlanChange change={change} key={key} />;
        }

        const label = fix.rowLabels.get(rowKeyOf(change)) ?? MODEL_LABELS[change.model];
        // A lone change to the row the fix is named after needs no heading of its own.
        const named = fix.changes.length === 1 && label === fix.location.trail.at(-1);

        return (
          <li className="flex flex-col gap-1" key={key}>
            {named ? null : <h3 className="text-sm font-semibold">{label}</h3>}
            <ChangeBody
              change={change}
              compact={compact}
              names={fix.names}
              pictures={fix.pictures}
            />
            {change.model === "Step" && change.op === "set" && (
              <FixMarks
                index={0}
                item={media.get(stepMarksKey(change.id))}
                lang={lang}
                remarked={false}
              />
            )}
          </li>
        );
      })}
    </ul>
  );
}
