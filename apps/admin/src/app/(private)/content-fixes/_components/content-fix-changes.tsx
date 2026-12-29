import { AdminJson } from "@/components/admin-json";
import { type ContentFixDetail, rowKeyOf } from "@/data/content-fixes/get-content-fix";
import { type StoredChange } from "@zoonk/core/content-fixes/contract";
import { iconMediaKey, stepMarksKey } from "@zoonk/core/content-fixes/media-schema";
import { CollectionChange } from "./content-fix-collection";
import { CoverPictures, IconDrawings, IconPicture } from "./content-fix-icon";
import { FixMarks } from "./content-fix-marks";
import { LibraryPicture, type MediaItem, type ReviewPictures } from "./content-fix-media-item";
import { PlanChange } from "./content-fix-plan";
import { Restored } from "./content-fix-restored";
import { ScreenListChange } from "./content-fix-screens";
import { type FieldChange, FieldChanges, type Names } from "./content-fix-values";

/** A lesson's plan and screen list each have their own view; every other change reads as fields. */
type FieldsChange = Exclude<StoredChange, { op: "setPlan" | "setScreens" }>;

const MODEL_LABELS: Record<StoredChange["model"], string> = {
  AcademyCourse: "Course on the page",
  AcademyShelf: "Group of courses",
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
  LessonIcon: "Lesson icon",
  LessonSentence: "Lesson sentence",
  LessonSource: "Lesson citations",
  LessonWord: "Lesson word",
  MediaAsset: "Media asset",
  MindMap: "Topic mind map",
  Organization: "Brand",
  Product: "Product",
  ProductRelease: "Product release",
  Sentence: "Sentence",
  SharedGrade: "Saved grade",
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

const ORDERED: ReadonlySet<string> = new Set(["setChapters", "setLessons"]);

const PICTURE_WORDS = {
  attachPicture: "Puts the picture back on this screen.",
  detachPicture: "Takes the picture off this screen. Other screens that show it keep it.",
};

const PRACTICE_WORDS = {
  retire: "Takes this question out of new practice.",
  unretire: "Puts this question back in new practice.",
};

type ReviewMedia = ReadonlyMap<string, MediaItem>;

function ChangeBody({
  change,
  compact,
  media,
  names,
  pictures,
}: {
  change: FieldsChange;
  compact: boolean;
  media: ReviewMedia;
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

  if (change.op === "setCourses") {
    return change.fields.map((field) => (
      <CollectionChange field={field} isOrdered key={field.field} names={names} />
    ));
  }

  return change.model === "ItemSet" ? (
    <ItemSetChange change={change} />
  ) : (
    <OperationChange
      change={change}
      compact={compact}
      media={media}
      names={names}
      pictures={pictures}
    />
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

function DeletedGrade({
  answer,
  feedback,
  isCorrect,
}: Extract<StoredChange, { model: "SharedGrade" }>["deleted"]) {
  return (
    <>
      <p className="text-sm">
        Everyone who types “{answer}” is told it’s {isCorrect ? "right" : "wrong"}. This deletes
        that grade, and the next person who types it is graded again.
      </p>
      {feedback && (
        <blockquote className="text-muted-foreground border-l-2 pl-3 text-sm">
          {feedback}
        </blockquote>
      )}
    </>
  );
}

// oxlint-disable-next-line complexity -- One flat case per operation, so the type check catches a missing one.
function OperationChange({
  change,
  compact,
  media,
  names,
  pictures,
}: {
  change: Exclude<FieldsChange, { model: "ItemSet" } | { op: "mergeInto" | "setCourses" }>;
  compact: boolean;
  media: ReviewMedia;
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
    case "setPrerequisites": {
      const isOrdered = ORDERED.has(change.op);

      return change.fields.map((field) => (
        <CollectionChange field={field} isOrdered={isOrdered} key={field.field} names={names} />
      ));
    }
    case "linkEdition":
    case "unlinkEdition":
    case "setCategories":
    case "setGraph":
    case "setOptions":
    case "setCitation":
      return fieldChanges(change.fields);
    case "set": {
      const icon = change.model === "LessonIcon" ? pictures.get(change.id) : null;

      return (
        <>
          {icon && <IconPicture url={icon.url} />}
          {change.model === "Lesson" && (
            <CoverPictures fields={change.fields} pictures={pictures} />
          )}
          {fieldChanges(change.fields.filter(({ field }) => field !== "iconId"))}
          <Restored change={change} />
        </>
      );
    }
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
    case "unretire":
      return <p className="text-sm">{PRACTICE_WORDS[change.op]}</p>;
    case "revoice":
      return <p className="text-sm">Records a new clip of “{change.text}”.</p>;
    case "restoreClip":
      return <Restored change={change} />;
    case "attachPicture":
    case "detachPicture":
      return (
        <>
          <p className="text-sm">{PICTURE_WORDS[change.op]}</p>
          <LibraryPicture mediaAssetId={change.mediaAssetId} pictures={pictures} />
        </>
      );
    case "redraw":
      return <IconDrawings before={change.before} item={media.get(iconMediaKey(change.id))} />;
    case "restoreDrawing":
      return <IconDrawings after={change.after} before={change.before} />;
    case "forget":
      return change.model === "SharedGrade" ? <DeletedGrade {...change.deleted} /> : null;
    // Only a company proposes these and it reviews them itself, so no fix staff can open holds one.
    case "archive":
    case "create":
    case "hide":
    case "leaveFindings":
    case "moveToRelease":
    case "putBack":
    case "remove":
    case "rewrite":
    case "show":
    case "takeFindings":
      return null;
    default:
      return change satisfies never;
  }
}

/**
 * Cached here, not only in its read: jsdiff reads the clock for its time limit, which a prefetch allows only inside a cache.
 * `compact` shows only the values that change, without each JSON field's whole before and after.
 */
export async function ContentFixChanges({
  compact = false,
  fix,
}: {
  compact?: boolean;
  fix: Pick<
    ContentFixDetail,
    "changes" | "drawings" | "location" | "media" | "names" | "pictures" | "rowLabels"
  >;
}) {
  "use cache: private";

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
              drawings={fix.drawings}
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
              media={media}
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
