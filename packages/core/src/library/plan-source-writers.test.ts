import { randomUUID } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { checkCoverage } from "@zoonk/ai/tasks/curriculum/coverage-check";
import { type PastQuestion } from "@zoonk/ai/tasks/items/past-questions";
import { writeWritingPrompt } from "@zoonk/ai/tasks/items/write-writing-prompt";
import { type ContentFixUnit, type Plan, type TransactionClient, prisma } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { goalFixture, planFixture, planItemFixture } from "@zoonk/testing/fixtures/goals";
import {
  chapterSkillFixture,
  courseChapterFixture,
  libraryChapterFixture,
} from "@zoonk/testing/fixtures/library-chapters";
import {
  chapterLessonFixture,
  lessonSkillFixture,
  libraryLessonFixture,
} from "@zoonk/testing/fixtures/library-lessons";
import { libraryStepFixture, mediaAssetFixture } from "@zoonk/testing/fixtures/library-steps";
import { listeningSetFixture } from "@zoonk/testing/fixtures/listening";
import { organizationFixture } from "@zoonk/testing/fixtures/orgs";
import {
  itemFixture,
  itemSetFixture,
  skillFixture,
  textSetContent,
} from "@zoonk/testing/fixtures/skills";
import { examBlueprintFixture, sourceFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_DAY, MS_PER_WEEK } from "@zoonk/utils/date";
import { describe, expect, it, vi } from "vitest";
import { passkeyFixture } from "../../../auth/src/passkeys/_test-utils/passkey-authenticator";
import { companyChange } from "../_test-utils/company-change-cases";
import { companyWorld } from "../_test-utils/company-world";
import { waitForBlockedStatement } from "../_test-utils/learner-lock";
import { mockAdminSession } from "../_test-utils/mock-session";
import { approvalFor } from "../_test-utils/staff-approval";
import { openLessonRewrite, restoreEarlierLesson } from "../brands/changes/approved-rewrites";
import { endTeamStudy } from "../brands/team/_utils/end-team-study";
import { appliedFixFixture } from "../content-fixes/_test-utils/applied-fix";
import {
  applyFixChanges,
  lockFixPlans,
  lockFixRows,
} from "../content-fixes/_utils/apply-content-fix";
import { STAFF_SCOPE } from "../content-fixes/_utils/fix-scope";
import { type StoredChange, contentFixChangesSchema } from "../content-fixes/contract";
import { prepareProposedChange } from "../content-fixes/handlers/registry";
import {
  ENGLISH,
  LANGUAGES,
  MATH,
  SPANISH,
  choiceBlueprintFixture,
} from "../exams/choices/_test-utils/choice-blueprint";
import { writingPromptRunFixture } from "../exams/essays/_test-utils/writing-prompt-run";
import { CGU } from "../exams/mocks/_test-utils/cgu-written";
import { loadPlanContext } from "../plans/_utils/plan-context";
import { resolvePlanInputDependents } from "../plans/_utils/plan-input-dependencies";
import { computePath } from "../plans/path/compute-path";
import { parsePlanGraph } from "../plans/path/plan-state";
import { writePlanInputs } from "./_utils/plan-input-write";
import { attachChapterToCourse } from "./chapters/attach-course-chapter";
import { addCoveredExamSkills } from "./curriculum/_test-utils/covered-exam-skills";
import { findEarlyOutlineChapter } from "./curriculum/early-outline-chapter";
import { resetExamSkillGraphForAdmin } from "./curriculum/exam-skill-graph-reset";
import { loadGoalCurriculumInputs } from "./curriculum/goal-curriculum-inputs";
import { placeChaptersAfter } from "./curriculum/place-chapters-after";
import { saveExamSkillGraph } from "./curriculum/reusable-curriculum";
import { saveLessonSpecs } from "./curriculum/save-lesson-specs";
import { tagTeachingChapters } from "./curriculum/teaching-chapters";
import { examStructureSchema } from "./exams/blueprint-contract";
import { getExamFormats } from "./exams/exam-choice-format";
import { recordChoiceOptions } from "./exams/record-choice-options";
import { recordExamDays } from "./exams/record-exam-days";
import { recordSubjectQuestions } from "./exams/record-subject-questions";
import { recordTopicFrequency } from "./exams/record-topic-frequency";
import { holdBackLessonDraft } from "./generation/hold-back-lesson";
import { mockDecision, mockSearchTerms, uniqueWord } from "./identity/_test-utils/identity-mocks";
import {
  generatedMultipleChoice,
  generatedProvenance,
  keyChecked,
} from "./items/_test-utils/generated-items";
import { createItems } from "./items/create-items";
import { savePastQuestions } from "./items/past-questions";
import { getAlphabetIdentityKey } from "./language/alphabet/alphabet-identity";
import { publishAlphabetLesson } from "./language/alphabet/write-alphabet-lesson";
import { readLessonRepairBase } from "./lessons/_utils/lesson-repair-base";
import {
  type LessonScreenToSave,
  publishStagedLessonVersion,
  saveLessonContent,
  stageLessonVersion,
} from "./lessons/_utils/save-lesson-content";
import { createLibraryLesson } from "./lessons/create-library-lesson";
import { deleteRetiredSteps } from "./lessons/lesson-versions";
import { placeChapterLessons } from "./lessons/place-chapter-lessons";
import { releaseSetAsideLesson } from "./lessons/redraft-set-aside-lesson";
import { getListeningAudioKey } from "./listening/listening-audio-key";
import { listeningContentSchema } from "./listening/listening-content";
import { prepareListeningRecording } from "./listening/voice-listening-set";
import { removeImageAsset } from "./media/check-image-asset";
import {
  drawnScreen,
  temperatureSpec,
  writtenTemperatureLesson,
} from "./quality/_test-utils/written-lessons";
import { setAsidePublishedLesson } from "./quality/set-aside-published-lesson";
import { retireRewrittenItems } from "./review-flags/flagged-items";
import { replaceFlaggedDrills } from "./review-flags/rewrite-flagged-drills";
import { toStepContent } from "./steps/written-screens";

const SOURCE_ROOT = fileURLToPath(new URL("..", import.meta.url));

const PLANNER_MODELS =
  "skill|skillPrerequisite|lesson|lessonSkill|chapter|chapterLesson|chapterSkill|courseChapter|item|itemSet|examBlueprint|examSkillGraph";

const WRITE_OPERATIONS =
  "create|createMany|createManyAndReturn|update|updateMany|updateManyAndReturn|upsert|delete|deleteMany";

const PLANNER_TABLES =
  "skills|skill_prerequisites|library_lessons|lesson_skills|library_chapters|chapter_lessons|chapter_skills|course_chapters|items|item_sets|exam_blueprints|localized_exam_skill_graphs";

const CLIENT_WRITE = new RegExp(
  String.raw`\b(?:prisma|tx|transaction)\.(${PLANNER_MODELS})\.(${WRITE_OPERATIONS})\b`,
  "gu",
);

const RAW_WRITE = new RegExp(
  String.raw`(?:INSERT INTO|UPDATE|DELETE FROM)\s+"?(${PLANNER_TABLES})"?\b`,
  "gu",
);

const LOADER_FILES = [
  "plans/_utils/exam-option-skills.ts",
  "plans/_utils/goal-uses-tools.ts",
  "plans/_utils/planner-exam-facts.ts",
  "plans/_utils/planner-inputs.ts",
  "plans/_utils/planner-lessons.ts",
  "plans/_utils/quick-bases.ts",
  "plans/_utils/replan.ts",
  "library/curriculum/chapter-taught-lessons.ts",
  "learner/_utils/goal-skill-graph.ts",
  "checkpoints/_utils/boss-recordings.ts",
  "checkpoints/_utils/checkpoint-candidates.ts",
  "library/items/item-field.ts",
  "library/items/item-sets.ts",
  "exams/listening/listening-exam.ts",
  "exams/listening/listening-parts.ts",
  "exams/listening/listening-skills.ts",
  "exams/listening/pick-listening-sets.ts",
  "exams/listening/prepare-listening-part.ts",
];

type Registration =
  | { verdict: "covered" | "marks"; why: string; writes: string[] }
  | {
      fields: string[];
      readElsewhere?: Partial<Record<string, string>>;
      verdict: "excluded";
      why: string;
      writes: string[];
    };

const REGISTRY: Record<string, Registration[]> = {
  "brands/changes/approved-rewrites.ts": [
    {
      verdict: "marks",
      why: "a lesson leaves plans while it's written again, and comes back with its questions",
      writes: ["item.updateMany", "lesson.updateMany"],
    },
  ],
  "brands/problems/answer-course.ts": [
    {
      verdict: "covered",
      why: "a new course's only chapter, named before its lessons are placed, which mark",
      writes: ["chapter.create", "chapter.update"],
    },
    {
      fields: ["outlineRunId", "outlineStatus"],
      verdict: "excluded",
      why: "generation claims",
      writes: ["chapter.updateMany"],
    },
  ],
  "brands/team/_utils/end-team-study.ts": [
    {
      verdict: "marks",
      why: "a lesson written for one person from a question their old team owns",
      writes: ["lesson.deleteMany", "skill.deleteMany"],
    },
  ],
  "brands/team/team-content.ts": [
    {
      verdict: "covered",
      why: "a team's content is read only by plans of its own courses, which move with it or are deleted before it",
      writes: [
        "chapter.deleteMany",
        "item.deleteMany",
        "item.updateMany",
        "lesson.deleteMany",
        "raw:library_chapters",
        "raw:library_lessons",
        "raw:skills",
        "skill.deleteMany",
      ],
    },
  ],
  "content-fixes/_utils/apply-content-fix.ts": [
    {
      fields: ["updatedAt"],
      verdict: "excluded",
      why: "screen-only fixes bump the player version without changing plan inputs",
      writes: ["lesson.update"],
    },
  ],
  "content-fixes/_utils/vocabulary-unit.ts": [
    {
      fields: ["sentenceOrdersAttempts"],
      verdict: "excluded",
      why: "a word or sentence fix owes word orders again",
      writes: ["lesson.updateMany"],
    },
  ],
  "content-fixes/handlers/company-content-archive.ts": [
    {
      verdict: "marks",
      why: "an archived lesson teaches nothing until it's restored",
      writes: ["lessonSkill.createMany", "lessonSkill.deleteMany"],
    },
  ],
  "content-fixes/handlers/company-outline-rows.ts": [
    {
      verdict: "covered",
      why: "new rows, whose course or chapter company-outline.ts marks before writing them",
      writes: [
        "chapter.createMany",
        "courseChapter.createMany",
        "lesson.createMany",
        "lessonSkill.createMany",
        "skill.createMany",
      ],
    },
  ],
  "content-fixes/handlers/company-outline.ts": [
    {
      verdict: "marks",
      why: "a lesson added to a chapter people are in",
      writes: ["chapterLesson.create"],
    },
  ],
  "content-fixes/handlers/exam-facts.ts": [
    {
      verdict: "marks",
      why: "blueprint facts change plan inputs under the content-fix plan lock",
      writes: ["examBlueprint.update"],
    },
  ],
  "content-fixes/handlers/item-content.ts": [
    {
      verdict: "marks",
      why: "replacing or restoring a question changes which questions skill and exam plans pick",
      writes: ["item.create", "item.update"],
    },
  ],
  "content-fixes/handlers/item-set.ts": [
    {
      verdict: "marks",
      why: "whole-set replacement changes bank picks under the content-fix plan lock",
      writes: ["itemSet.create", "item.createMany", "item.updateMany"],
    },
  ],
  "content-fixes/handlers/lesson-plan.ts": [
    {
      verdict: "marks",
      why: "changing the lesson estimate changes plans that schedule it",
      writes: ["lesson.update"],
    },
  ],
  "content-fixes/handlers/lesson-screens/apply.ts": [
    {
      verdict: "marks",
      why: "adds and restores bank items under the content-fix plan lock",
      writes: ["item.createMany", "item.updateMany"],
    },
    {
      fields: ["summary"],
      readElsewhere: { "plans/_utils/replan.ts": "a plan's posted summary" },
      verdict: "excluded",
      why: "updates the lesson map",
      writes: ["lesson.update"],
    },
  ],
  "content-fixes/handlers/practice.ts": [
    {
      verdict: "marks",
      why: "retiring or restoring bank items changes skill and exam plans",
      writes: ["item.update"],
    },
  ],
  "content-fixes/handlers/shared-text.ts": [
    {
      verdict: "marks",
      why: "skill text changes plan inputs under the content-fix plan lock",
      writes: ["skill.update"],
    },
  ],
  "content-fixes/handlers/structure-graphs.ts": [
    {
      verdict: "marks",
      why: "a shared exam graph change marks plans built from its blueprint",
      writes: ["examSkillGraph.update"],
    },
  ],
  "content-fixes/handlers/structure-placements.ts": [
    {
      verdict: "marks",
      why: "whole collection edits resolve old and new dependents before deletion",
      writes: ["courseChapter.deleteMany", "raw:course_chapters"],
    },
  ],
  "content-fixes/handlers/structure-skills.ts": [
    {
      verdict: "marks",
      why: "skill memberships resolve old and new dependents before deletion",
      writes: [
        "chapterSkill.deleteMany",
        "chapterSkill.createMany",
        "lessonSkill.deleteMany",
        "lessonSkill.createMany",
      ],
    },
  ],
  "content-fixes/handlers/text-rows.ts": [
    {
      verdict: "marks",
      why: "chapter and lesson text and maps are plan inputs",
      writes: ["chapter.update", "lesson.update"],
    },
  ],
  "content-fixes/update-lessons-showing.ts": [
    {
      fields: ["updatedAt"],
      verdict: "excluded",
      why: "a word or sentence fix bumps the player version of every lesson showing it",
      writes: ["lesson.updateMany"],
    },
  ],
  "library/chapters/attach-course-chapter.ts": [
    {
      verdict: "marks",
      why: "placement and the goal skills it teaches: chapter lessons, tags, course",
      writes: ["chapterSkill.createMany", "courseChapter.upsert"],
    },
  ],
  "library/chapters/create-library-chapter.ts": [
    {
      verdict: "covered",
      why: "a new chapter is read only once placed and given lessons, which mark",
      writes: ["chapter.create"],
    },
  ],
  "library/claims/generation-claim.ts": [
    {
      fields: [
        "outlineRunId",
        "outlineStatus",
        "contentRunId",
        "contentStatus",
        "specRunId",
        "specStatus",
      ],
      verdict: "excluded",
      why: "generation claims",
      writes: ["chapter.updateMany", "lesson.updateMany"],
    },
  ],
  "library/curriculum/early-outline-chapter.ts": [
    { verdict: "marks", why: "removes a placement", writes: ["courseChapter.delete"] },
    {
      fields: ["model"],
      readElsewhere: { "plans/_utils/replan.ts": "a plan's own provenance" },
      verdict: "excluded",
      why: "relabels which model wrote the rows",
      writes: ["chapter.updateMany", "lesson.updateMany", "skill.updateMany"],
    },
  ],
  "library/curriculum/exam-graph-repair.ts": [
    { verdict: "marks", why: "the exam's shared graph", writes: ["examSkillGraph.update"] },
  ],
  "library/curriculum/exam-skill-graph-reset.ts": [
    { verdict: "marks", why: "the exam's shared graph", writes: ["examSkillGraph.deleteMany"] },
  ],
  "library/curriculum/place-chapters-after.ts": [
    {
      verdict: "marks",
      why: "chapter order: lessons are read in it",
      writes: ["courseChapter.updateMany", "raw:course_chapters"],
    },
  ],
  "library/curriculum/reusable-curriculum.ts": [
    {
      verdict: "marks",
      why: "the exam's shared graph, unless it's unchanged or another run's",
      writes: ["examSkillGraph.create", "examSkillGraph.updateMany"],
    },
  ],
  "library/curriculum/save-lesson-specs.ts": [
    {
      verdict: "marks",
      why: "chapter order and lesson minutes",
      writes: ["chapterLesson.updateMany", "lesson.updateMany", "raw:chapter_lessons"],
    },
  ],
  "library/curriculum/teaching-chapters.ts": [
    {
      verdict: "marks",
      why: "chapter tags: a skill's lessons come from the chapters it tags",
      writes: ["chapterSkill.createMany"],
    },
  ],
  "library/exams/check-freshness.ts": [
    {
      fields: ["nextCheckAt"],
      verdict: "excluded",
      why: "freshness schedule",
      writes: ["examBlueprint.update"],
    },
  ],
  "library/exams/freshness-checks.ts": [
    {
      fields: ["nextCheckAt"],
      verdict: "excluded",
      why: "freshness schedule",
      writes: ["examBlueprint.updateMany"],
    },
  ],
  "library/exams/notice-reading.ts": [
    {
      fields: ["setAside"],
      verdict: "excluded",
      why: "a set-aside notice version only spares research and freshness checks a reread",
      writes: ["raw:exam_blueprints"],
    },
  ],
  "library/exams/record-choice-options.ts": [
    {
      fields: ["pastOptions"],
      verdict: "excluded",
      why: "past options feed only a mock's format mix (see the behavioral case below)",
      writes: ["raw:exam_blueprints"],
    },
  ],
  "library/exams/record-exam-days.ts": [
    {
      verdict: "marks",
      why: "the exam's days and the basis its days are estimated from set a plan's date",
      writes: ["examBlueprint.update"],
    },
    {
      fields: ["claimedAt"],
      verdict: "excluded",
      why: "a lookup's claim stamp; the basis it keeps is written back as it was",
      writes: ["raw:exam_blueprints"],
    },
  ],
  "library/exams/record-subject-questions.ts": [
    {
      verdict: "marks",
      why: "past question counts size the mocks",
      writes: ["raw:exam_blueprints"],
    },
  ],
  "library/exams/record-topic-frequency.ts": [
    { verdict: "marks", why: "topic frequency weighs the topics", writes: ["raw:exam_blueprints"] },
  ],
  "library/exams/save-exam-blueprint.ts": [
    {
      verdict: "covered",
      why: "a new blueprint has no plan yet; updates run the blueprint protocol",
      writes: ["examBlueprint.create", "examBlueprint.update"],
    },
  ],
  "library/exams/words/place-stored-exam-skills.ts": [
    {
      verdict: "covered",
      why: "the placement save locks the exam and marks its plans in this language before publishing",
      writes: ["examSkillGraph.update"],
    },
  ],
  "library/exams/words/rename-exam-names.ts": [
    {
      verdict: "covered",
      why: "the exam word fix and release repair lock the exam and mark its plans",
      writes: ["examSkillGraph.update", "item.update", "itemSet.update"],
    },
  ],
  "library/exams/words/rename-learner-records.ts": [
    {
      verdict: "covered",
      why: "the exam word fix and release repair lock the exam and mark its plans",
      writes: ["courseChapter.updateMany"],
    },
  ],
  "library/explanations/save-explanation.ts": [
    {
      fields: ["contentStatus", "relatedQuestions", "summary"],
      readElsewhere: { "plans/_utils/replan.ts": "a plan's posted summary" },
      verdict: "excluded",
      why: "publication (its content marker stays)",
      writes: ["lesson.updateMany"],
    },
  ],
  "library/generation/hold-back-lesson.ts": [
    { verdict: "marks", why: "a set-aside lesson leaves plans", writes: ["lesson.updateMany"] },
  ],
  "library/generation/lesson-generation-state.ts": [
    {
      fields: ["contentStatus", "specStatus"],
      verdict: "excluded",
      why: "generation state",
      writes: ["lesson.updateMany"],
    },
  ],
  "library/items/create-item-set.ts": [
    {
      fields: [],
      verdict: "excluded",
      why: "sets start unvoiced, outside the text bank (see the set case below)",
      writes: ["itemSet.create"],
    },
  ],
  "library/items/create-items.ts": [
    { verdict: "marks", why: "bank items on a skill", writes: ["item.createManyAndReturn"] },
  ],
  "library/items/numeric-skills.ts": [
    {
      fields: ["isQuantitative"],
      verdict: "excluded",
      why: "exam format hints",
      writes: ["skill.update"],
    },
  ],
  "library/items/past-questions.ts": [
    { verdict: "marks", why: "bank items on the exam's skills", writes: ["item.createMany"] },
  ],
  "library/items/recalibrate-item-difficulty.ts": [
    {
      fields: ["difficulty", "discrimination"],
      verdict: "excluded",
      why: "item calibration",
      writes: ["raw:items"],
    },
  ],
  "library/items/write-writing-item.ts": [
    {
      verdict: "marks",
      why: "a writing prompt becomes available for the exam",
      writes: ["item.createMany"],
    },
  ],
  "library/language/_utils/save-language-lesson.ts": [
    {
      fields: ["contentStatus", "sentenceOrdersAttempts", "summary"],
      readElsewhere: { "plans/_utils/replan.ts": "a plan's posted summary" },
      verdict: "excluded",
      why: "publication (its content marker stays)",
      writes: ["lesson.updateMany"],
    },
  ],
  "library/language/alphabet/write-alphabet-lesson.ts": [
    {
      verdict: "marks",
      why: "a published or fixed version can rename the lesson",
      writes: ["lesson.update", "lesson.updateMany"],
    },
  ],
  "library/language/write-owed-sentence-orders.ts": [
    {
      fields: ["updatedAt"],
      verdict: "excluded",
      why: "cache freshness after a lesson's word orders are saved",
      writes: ["lesson.updateMany"],
    },
    {
      fields: ["sentenceOrdersAttempts"],
      verdict: "excluded",
      why: "word-order attempt claims",
      writes: ["raw:library_lessons"],
    },
  ],
  "library/lessons/_utils/save-lesson-content.ts": [
    {
      verdict: "marks",
      why: "bank items on the screens' skills",
      writes: ["lesson.update", "lesson.updateMany"],
    },
  ],
  "library/lessons/_utils/screen-question-item.ts": [
    {
      verdict: "covered",
      why: "lesson publication and staff screen fixes lock the question's skill first",
      writes: ["item.create", "item.update"],
    },
  ],
  "library/lessons/create-library-lesson.ts": [
    {
      verdict: "marks",
      why: "new lessons teaching skills",
      writes: ["lesson.create", "lesson.createManyAndReturn", "lessonSkill.createMany"],
    },
  ],
  "library/lessons/lesson-laws.ts": [
    {
      fields: ["specRunId", "specStatus", "updatedAt"],
      verdict: "excluded",
      why: "generation claims: a plan saved from memory is planned again once",
      writes: ["raw:library_lessons"],
    },
  ],
  "library/lessons/lesson-versions.ts": [
    { verdict: "marks", why: "retires bank items no screen asks", writes: ["item.updateMany"] },
  ],
  "library/lessons/place-chapter-lessons.ts": [
    {
      verdict: "marks",
      why: "chapter membership, order and tools",
      writes: ["chapter.update", "chapterLesson.createMany", "chapterLesson.deleteMany"],
    },
  ],
  "library/lessons/redraft-set-aside-lesson.ts": [
    {
      verdict: "marks",
      why: "a set-aside lesson comes back to plans",
      writes: ["lesson.updateMany"],
    },
  ],
  "library/listening/voice-listening-set.ts": [
    { verdict: "marks", why: "a voiced set joins the recordings", writes: ["itemSet.updateMany"] },
  ],
  "library/marks/tag-lesson-marks.ts": [
    {
      fields: ["stagedSummary", "summary"],
      readElsewhere: { "plans/_utils/replan.ts": "a plan's posted summary" },
      verdict: "excluded",
      why: "adds the map's about lines, icon needs and icons, which no plan reads",
      writes: ["lesson.updateMany"],
    },
  ],
  "library/media/check-image-asset.ts": [
    { verdict: "marks", why: "retires bank items", writes: ["item.updateMany"] },
    {
      fields: ["updatedAt"],
      verdict: "excluded",
      why: "cache freshness",
      writes: ["item.updateMany"],
    },
  ],
  "library/products/release-advance.ts": [
    {
      fields: ["contentStatus", "specStatus"],
      verdict: "excluded",
      why: "generation claims: lessons planned for the old release plan again",
      writes: ["lesson.updateMany"],
    },
  ],
  "library/products/whats-new-chapter.ts": [
    {
      verdict: "covered",
      why: "a release's new skills are read only once a chapter teaching them is placed, which marks",
      writes: ["skill.createMany"],
    },
  ],
  "library/quality/pull-lesson-for-fix.ts": [
    {
      fields: ["contentStatus"],
      verdict: "excluded",
      why: "a pulled lesson keeps its content marker",
      writes: ["lesson.updateMany"],
    },
  ],
  "library/quality/set-aside-published-lesson.ts": [
    { verdict: "marks", why: "a set-aside lesson leaves plans", writes: ["lesson.update"] },
  ],
  "library/review-flags/flagged-items.ts": [
    {
      verdict: "marks",
      why: "retires flagged bank items once written again",
      writes: ["item.updateMany"],
    },
  ],
  "library/review-flags/rewrite-flagged-drills.ts": [
    { verdict: "marks", why: "bank item content", writes: ["item.update"] },
  ],
  "library/skills/create-skill.ts": [
    {
      verdict: "covered",
      why: "the skill protocol locks the endpoints (`skill-input-write`)",
      writes: ["skill.create", "skillPrerequisite.createMany", "skillPrerequisite.deleteMany"],
    },
  ],
  "library/skills/merge-skill.ts": [
    {
      verdict: "covered",
      why: "the skill protocol marks dependent plans before moving a second take to the survivor",
      writes: ["lesson.update"],
    },
    {
      verdict: "covered",
      why: "the skill protocol locks the endpoints and aliases (`skill-input-write`)",
      writes: [
        "chapterSkill.createMany",
        "chapterSkill.deleteMany",
        "item.updateMany",
        "lessonSkill.createMany",
        "lessonSkill.deleteMany",
        "skill.updateMany",
        "skillPrerequisite.createMany",
        "skillPrerequisite.deleteMany",
      ],
    },
  ],
  "library/skills/tag-skill-levels.ts": [
    {
      fields: ["cefrAttempts", "cefrLevel"],
      verdict: "excluded",
      why: "a skill's level within its band, read by views and certificates, not the planner",
      writes: ["raw:skills", "skill.updateMany"],
    },
  ],
  "library/sources/read-public-pdf.ts": [
    {
      fields: ["sourceHash"],
      verdict: "excluded",
      why: "only the hash identifying the same notice changes, including a set-aside reading",
      writes: ["raw:exam_blueprints"],
    },
  ],
  "seed/create-seeded-unwritten-lesson.ts": [
    {
      verdict: "covered",
      why: "seed tooling: a persona copy's private lesson with nothing written, which a real writing run fills",
      writes: ["lesson.create"],
    },
  ],
  "seed/finish-seeded-lesson-writing.ts": [
    {
      verdict: "covered",
      why: "seed tooling: a persona copy's lesson given its source lesson's written screens, as its writer would leave it",
      writes: ["lesson.update"],
    },
  ],
  "seed/start-seeded-mock.ts": [
    {
      verdict: "covered",
      why: "seed tooling: a persona copy's own mock questions, retired in the transaction that writes them, so no plan reads them",
      writes: ["item.createMany", "item.deleteMany", "item.updateMany"],
    },
  ],
  "seed/write-foreign-exam-plan.ts": [
    {
      verdict: "covered",
      why: "seed tooling: a persona copy's own exam blueprint, created before the copy's plan links to it, so no plan read it earlier",
      writes: ["examBlueprint.create"],
    },
  ],
};

function listSourceFiles(directory: string): string[] {
  return readdirSync(directory, { recursive: true, withFileTypes: true }).flatMap((entry) => {
    const path = join(entry.parentPath, entry.name);
    const file = relative(SOURCE_ROOT, path);

    return entry.isFile() &&
      file.endsWith(".ts") &&
      !file.endsWith(".test.ts") &&
      !file.includes("_test-utils")
      ? [file]
      : [];
  });
}

function scanWrites(): Map<string, Set<string>> {
  const writes = new Map<string, Set<string>>();

  for (const file of listSourceFiles(SOURCE_ROOT)) {
    const text = readFileSync(join(SOURCE_ROOT, file), "utf8");

    const found = [
      ...[...text.matchAll(CLIENT_WRITE)].map(([, model, operation]) => `${model}.${operation}`),
      ...[...text.matchAll(RAW_WRITE)].map(([, table]) => `raw:${table}`),
    ];

    if (found.length > 0) {
      writes.set(file, new Set(found));
    }
  }

  return writes;
}

const DATABASE_ROOT = fileURLToPath(new URL("../../../db/src", import.meta.url));

const PLAN_WRITE = new RegExp(
  String.raw`\b(?:prisma|tx|transaction)\.plan\.(?:${WRITE_OPERATIONS})\b|(?:INSERT INTO|UPDATE)\s+"?plans"?\b`,
  "u",
);

const PLAN_SOURCE_FIELD = /\b(?:sourceSkillIds|source_skill_ids)\b/u;

const PLAN_SOURCE_WRITERS: Record<string, string> = {
  "plans/path/commit-path.ts": "ordered paths register their sources",
};

function writesPlanSources(code: string): boolean {
  return PLAN_WRITE.test(code) && PLAN_SOURCE_FIELD.test(code);
}

function readCode(file: string): string {
  return readFileSync(join(SOURCE_ROOT, file), "utf8")
    .replaceAll(/\/\*[\s\S]*?\*\//gu, "")
    .replaceAll(/^\s*\/\/.*$/gmu, "");
}

function readLoaders(): Record<string, string> {
  return Object.fromEntries(LOADER_FILES.map((file) => [file, readCode(file)]));
}

describe("plan source writer coverage", () => {
  it("registers every write of a model plans read, and no write that's gone", () => {
    const scanned = scanWrites();

    const unregistered = [...scanned].flatMap(([file, writes]) =>
      [...writes].flatMap((write) =>
        (REGISTRY[file] ?? []).some((entry) => entry.writes.includes(write))
          ? []
          : [`${file} ${write}`],
      ),
    );

    const stale = Object.entries(REGISTRY).flatMap(([file, entries]) =>
      entries.flatMap((entry) =>
        entry.writes.flatMap((write) =>
          scanned.get(file)?.has(write) ? [] : [`${file} ${write}`],
        ),
      ),
    );

    expect(unregistered).toStrictEqual([]);
    expect(stale).toStrictEqual([]);
  });

  it("writes a plan's sources only where they're registered", () => {
    const writers = [
      ...listSourceFiles(SOURCE_ROOT),
      ...listSourceFiles(DATABASE_ROOT).filter(
        (file) => !file.includes("/generated/") && !file.includes("/prisma/"),
      ),
    ].filter((file) => writesPlanSources(readCode(file)));

    expect(writers.toSorted()).toStrictEqual(Object.keys(PLAN_SOURCE_WRITERS).toSorted());
  });

  it("excludes only writes of fields no loader reads", () => {
    const loaders = readLoaders();

    const read = Object.entries(REGISTRY).flatMap(([file, entries]) =>
      entries.flatMap((entry) =>
        entry.verdict === "excluded"
          ? entry.fields.flatMap((field) =>
              Object.entries(loaders).flatMap(([loader, text]) =>
                new RegExp(String.raw`\b${field}\b`, "u").test(text) &&
                entry.readElsewhere?.[loader] === undefined
                  ? [`${file} ${field} read in ${loader}`]
                  : [],
              ),
            )
          : [],
      ),
    );

    expect(read).toStrictEqual([]);
  });

  it("keeps new item sets unvoiced and out of the text bank", () => {
    const createSet = readCode("library/items/create-item-set.ts");
    const itemField = readCode("library/items/item-field.ts");

    expect(createSet).not.toMatch(/\bmediaAssetId\b/u);
    expect(itemField).toMatch(/setId: null/u);
  });

  it("keeps past options out of the loaders, behind the helpers that read them", () => {
    const loaders = Object.values(readLoaders()).join("\n");

    const helpers = [
      "pastOptions",
      "getExamFormats",
      "getExamChoiceFormat",
      "getExamChoiceFormats",
      "getMockFormatMix",
      "getFormatMixSource",
      "fitsExamOptions",
      "fitsExamChoice",
    ];

    expect(
      helpers.filter((name) => new RegExp(String.raw`\b${name}\b`, "u").test(loaders)),
    ).toStrictEqual([]);
  });
});

const SHARE_LOCKS = {
  exam_blueprints: (tx: TransactionClient, id: string) =>
    tx.$queryRaw`SELECT id FROM exam_blueprints WHERE id = ${id}::uuid FOR SHARE`,
  library_lessons: (tx: TransactionClient, id: string) =>
    tx.$queryRaw`SELECT id FROM library_lessons WHERE id = ${id}::uuid FOR SHARE`,
  skills: (tx: TransactionClient, id: string) =>
    tx.$queryRaw`SELECT id FROM skills WHERE id = ${id}::uuid FOR SHARE`,
};

type SourceRoot = { id: string; table: keyof typeof SHARE_LOCKS };

const READER_TIMEOUT_MS = 20_000;

function holdShare({ id, table }: SourceRoot) {
  const held = Promise.withResolvers<number>();
  const released = Promise.withResolvers<null>();

  const done = prisma.$transaction(
    async (tx) => {
      await SHARE_LOCKS[table](tx, id);
      const [backend] = await tx.$queryRaw<{ pid: number }[]>`SELECT pg_backend_pid() AS pid`;
      held.resolve(backend?.pid ?? 0);
      await released.promise;
    },
    { timeout: READER_TIMEOUT_MS },
  );

  done.catch((error: unknown) => held.reject(error));

  return { done, pid: held.promise, release: () => released.resolve(null) };
}

type WriterCase = {
  expectWritten: () => Promise<void>;
  inputMarks?: number;
  marks?: number;
  plan: Pick<Plan, "id" | "inputVersion" | "sourceVersion">;
  root: SourceRoot;
  write: () => Promise<unknown>;
};

async function writeWhileRead({ expectWritten, plan, root, write }: WriterCase) {
  const reader = holdShare(root);
  const readerPid = await reader.pid;
  const writing = write();
  const sourceLock = new RegExp(String.raw`FROM ${root.table}\b[\s\S]*FOR NO KEY UPDATE`, "u");

  try {
    await waitForBlockedStatement(readerPid, sourceLock);
  } finally {
    reader.release();
    await Promise.all([reader.done, writing]);
  }

  await expectWritten();

  return prisma.plan.findUniqueOrThrow({
    select: { inputVersion: true, sourceVersion: true },
    where: { id: plan.id },
  });
}

function lessonRoot(id: string): SourceRoot {
  return { id, table: "library_lessons" };
}

function skillRoot(id: string): SourceRoot {
  return { id, table: "skills" };
}

function blueprintRoot(id: string): SourceRoot {
  return { id, table: "exam_blueprints" };
}

type GoalAttrs = Omit<Parameters<typeof goalFixture>[0], "userId">;
type PlanAttrs = Omit<Parameters<typeof planFixture>[0], "goalId">;

async function learnerPlan({ goal, plan }: { goal?: GoalAttrs; plan?: PlanAttrs } = {}) {
  const user = await userFixture();
  const created = await goalFixture({ ...goal, userId: user.id });
  return planFixture({ ...plan, goalId: created.id });
}

async function planOnLesson(lessonId: string) {
  const plan = await learnerPlan();
  await planItemFixture({ lessonId, planId: plan.id });
  return plan;
}

function examPlan(examBlueprintId: string) {
  return learnerPlan({ goal: { examBlueprintId, kind: "exam", language: "pt" } });
}

const DATED_PROVENANCE = {
  generatedAt: new Date(),
  model: "test/fixture",
  promptVersion: "test",
  runId: "plan-source-writers",
};

const SCOPE = {
  generalGoal: null,
  language: "en",
  ownerId: null,
  targetLanguage: null,
  teamId: null,
};

function checkScreen(skillId: string): LessonScreenToSave {
  return {
    content: {
      basis: null,
      options: [
        { id: "right", isCorrect: true, reason: "Two halves make a whole.", text: "2" },
        { id: "wrong", isCorrect: false, reason: "A whole contains two halves.", text: "3" },
      ],
      question: "How many halves make a whole?",
    },
    kind: "check",
    mathItem: null,
    provenance: { ...generatedProvenance(), sources: [] },
    skillId,
  };
}

async function claimedLesson() {
  const workflowRunId = randomUUID();

  const [lesson, skill] = await Promise.all([
    libraryLessonFixture({ contentRunId: workflowRunId, contentStatus: "running" }),
    skillFixture(),
  ]);

  await lessonSkillFixture({ lessonId: lesson.id, skillId: skill.id });
  return { lesson, skill, workflowRunId };
}

async function publishedLesson() {
  const [lesson, skill] = await Promise.all([
    libraryLessonFixture({ contentStatus: "completed" }),
    skillFixture(),
  ]);

  await Promise.all([
    libraryStepFixture({ lessonId: lesson.id, version: 1 }),
    lessonSkillFixture({ lessonId: lesson.id, skillId: skill.id }),
  ]);

  return { lesson, skill };
}

function readLesson(lessonId: string) {
  return prisma.lesson.findUniqueOrThrow({
    omit: { spec: true, summary: true },
    where: { id: lessonId },
  });
}

async function publishLessonCase(): Promise<WriterCase> {
  const { lesson, skill, workflowRunId } = await claimedLesson();
  const plan = await planOnLesson(lesson.id);

  return {
    expectWritten: () =>
      expect(prisma.step.count({ where: { lessonId: lesson.id } })).resolves.toBe(1),
    plan,
    root: lessonRoot(lesson.id),
    write: () =>
      saveLessonContent({
        language: "en",
        lessonId: lesson.id,
        screens: [checkScreen(skill.id)],
        summary: { ideas: [], shape: "hub" },
        workflowRunId,
      }),
  };
}

function mathScreen(skillId: string): LessonScreenToSave {
  const written = writtenTemperatureLesson().screens[3];

  const converted =
    written && toStepContent(drawnScreen(written), { allowImage: false, language: "en" });

  if (!converted?.ok) {
    throw new Error("Expected a numeric screen");
  }

  return { ...checkScreen(skillId), ...converted };
}

async function mathItemCase(): Promise<WriterCase> {
  const { lesson, skill, workflowRunId } = await claimedLesson();
  const plan = await learnerPlan({ plan: { sourceSkillIds: [skill.id] } });

  return {
    expectWritten: () =>
      expect(prisma.item.count({ where: { skillId: skill.id } })).resolves.toBe(1),
    plan,
    root: skillRoot(skill.id),
    write: () =>
      saveLessonContent({
        language: "en",
        lessonId: lesson.id,
        screens: [mathScreen(skill.id)],
        summary: { ideas: [], shape: "hub" },
        workflowRunId,
      }),
  };
}

async function stagedMathItemCase(): Promise<WriterCase> {
  const { lesson, skill } = await publishedLesson();

  const version = await stageLessonVersion({
    language: "en",
    lessonId: lesson.id,
    replaces: 1,
    screens: [mathScreen(skill.id)],
    summary: { ideas: [], shape: "hub" },
  });

  const plan = await learnerPlan({ plan: { sourceSkillIds: [skill.id] } });

  return {
    expectWritten: () =>
      expect(prisma.item.count({ where: { skillId: skill.id } })).resolves.toBe(1),
    plan,
    root: skillRoot(skill.id),
    write: () => publishStagedLessonVersion({ lessonId: lesson.id, version: version ?? 0 }),
  };
}

async function lessonVersionCase(): Promise<WriterCase> {
  const { lesson, skill } = await publishedLesson();
  const plan = await planOnLesson(lesson.id);

  return {
    expectWritten: () =>
      expect(prisma.step.count({ where: { lessonId: lesson.id, version: 2 } })).resolves.toBe(1),
    plan,
    root: lessonRoot(lesson.id),
    write: () =>
      stageLessonVersion({
        language: "en",
        lessonId: lesson.id,
        replaces: 1,
        screens: [checkScreen(skill.id)],
        summary: { ideas: [], shape: "hub" },
      }),
  };
}

async function holdBackCase(): Promise<WriterCase> {
  const { lesson, workflowRunId } = await claimedLesson();
  const plan = await planOnLesson(lesson.id);

  return {
    expectWritten: () =>
      expect(readLesson(lesson.id)).resolves.toMatchObject({ contentStatus: "pending" }),
    plan,
    root: lessonRoot(lesson.id),
    write: () =>
      holdBackLessonDraft({
        lessonId: lesson.id,
        model: "test/fixture",
        problems: [{ problem: "The answer is incorrect.", screen: 0 }],
        workflowRunId,
      }),
  };
}

async function setAsideCase(): Promise<WriterCase> {
  const { lesson } = await publishedLesson();
  const plan = await planOnLesson(lesson.id);

  return {
    expectWritten: () =>
      expect(readLesson(lesson.id)).resolves.toMatchObject({ setAsideAt: expect.any(Date) }),
    inputMarks: 1,
    plan,
    root: lessonRoot(lesson.id),
    write: async () =>
      setAsidePublishedLesson({
        lessonId: lesson.id,
        repairBase: (await readLessonRepairBase({ lessonId: lesson.id, version: 1 })) ?? "",
        version: 1,
      }),
  };
}

async function redraftCase(): Promise<WriterCase> {
  const lesson = await libraryLessonFixture({ contentStatus: "failed", setAsideAt: new Date() });
  const plan = await planOnLesson(lesson.id);

  return {
    expectWritten: () => expect(readLesson(lesson.id)).resolves.toMatchObject({ setAsideAt: null }),
    inputMarks: 1,
    plan,
    root: lessonRoot(lesson.id),
    write: () => releaseSetAsideLesson(lesson.id),
  };
}

async function newLessonCase(): Promise<WriterCase> {
  const skill = await skillFixture();
  const plan = await learnerPlan({ plan: { sourceSkillIds: [skill.id] } });
  const identityKey = `test-lesson-${randomUUID()}`;

  return {
    expectWritten: () =>
      expect(
        prisma.lessonSkill.count({ where: { lesson: { identityKey }, skillId: skill.id } }),
      ).resolves.toBe(1),
    plan,
    root: skillRoot(skill.id),
    write: () =>
      createLibraryLesson({
        description: "Work out a price after a markdown",
        estimatedMinutes: 3,
        homeChapterId: null,
        identityKey,
        language: "en",
        level: "beginner",
        ownerId: null,
        provenance: generatedProvenance(),
        skillIds: [skill.id],
        targetLanguage: null,
        title: "Markdowns",
      }),
  };
}

async function itemsCase(): Promise<WriterCase> {
  const skill = await skillFixture();
  const plan = await learnerPlan({ plan: { sourceSkillIds: [skill.id] } });

  return {
    expectWritten: () =>
      expect(prisma.item.count({ where: { skillId: skill.id } })).resolves.toBe(1),
    plan,
    root: skillRoot(skill.id),
    write: () =>
      createItems({
        format: "multipleChoice",
        items: [generatedMultipleChoice()],
        language: "en",
        provenance: generatedProvenance(),
        skillId: skill.id,
      }),
  };
}

async function writingPromptCase(): Promise<WriterCase> {
  const blueprint = await examBlueprintFixture({ language: "pt", structure: CGU });
  const plan = await examPlan(blueprint.id);
  const goal = await prisma.goal.findUniqueOrThrow({ where: { id: plan.goalId } });

  const { itemId, write } = await writingPromptRunFixture({
    count: 1,
    goalId: goal.id,
    taskKey: "short",
    userId: goal.userId,
  });

  vi.mocked(writeWritingPrompt, { partial: true }).mockImplementation(async ({ input }) => ({
    data: {
      aspects: [
        {
          criterionId: "case",
          description: "Apply the rule",
          kind: "definitePoint",
          points: 1,
          steps: null,
        },
      ],
      assessedSkillIds: input.skills.map((skill) => skill.id),
      context: null,
      criteria: [{ id: "case", name: "Application", points: 1 }],
      keyPoints: ["Apply the rule"],
      lines: null,
      question: "Explain how the rule applies.",
      sampleOutline: "Rule and analysis",
      title: "Applying the rule",
    },
    provenance: {
      ...generatedProvenance(),
      latencyMs: 1,
      provider: "fixture",
      requestedModel: "fixture",
      usage: {},
    },
  }));

  return {
    expectWritten: () =>
      expect(prisma.item.findUnique({ where: { id: itemId } })).resolves.not.toBeNull(),
    plan,
    root: blueprintRoot(blueprint.id),
    write,
  };
}

const PAPER_TEXT = `QUESTÃO 91
Um celular custava R$ 1.000,00 e teve dois aumentos seguidos de 10%.
Qual é o novo preço do celular?
A R$ 1.200,00
B R$ 1.210,00
C R$ 1.100,00
D R$ 1.020,00
E R$ 1.201,00`;

function copiedQuestion(): PastQuestion {
  const options = ["R$ 1.200,00", "R$ 1.210,00", "R$ 1.100,00", "R$ 1.020,00", "R$ 1.201,00"];

  return {
    citation: "Enem 2023, 2º dia, questão 91",
    item: {
      context: "Um celular custava R$ 1.000,00 e teve dois aumentos seguidos de 10%.",
      difficulty: "easy",
      fixedOrder: false,
      format: "multipleChoice",
      image: null,
      options: options.map((text) => ({
        isCorrect: text === "R$ 1.210,00",
        misconception: text === "R$ 1.210,00" ? null : "Soma os aumentos",
        reason: "Motivo.",
        text,
      })),
      question: "Qual é o novo preço do celular?",
      visual: null,
    },
    number: "91",
    skill: 1,
  };
}

async function pastQuestionsCase(): Promise<WriterCase> {
  const [skill, paper, blueprint] = await Promise.all([
    skillFixture({ language: "pt", name: "Aumentos percentuais sucessivos" }),
    sourceFixture({ extractedText: PAPER_TEXT, language: "pt", title: "Enem 2023, caderno azul" }),
    examBlueprintFixture({ language: "pt", name: "Enem" }),
  ]);

  const plan = await learnerPlan({ plan: { sourceSkillIds: [skill.id] } });

  return {
    expectWritten: () =>
      expect(
        prisma.item.count({
          where: { examBlueprintId: blueprint.id, skillId: skill.id, sourceId: paper.id },
        }),
      ).resolves.toBe(1),
    plan,
    root: skillRoot(skill.id),
    write: () =>
      savePastQuestions({
        paperText: PAPER_TEXT,
        provenance: generatedProvenance(),
        questions: [copiedQuestion()],
        target: {
          country: blueprint.country,
          exam: "Enem",
          examBlueprintId: blueprint.id,
          format: "multipleChoice",
          language: "pt",
          optionCount: 5,
          paper: { id: paper.id, title: paper.title },
          skills: [{ description: skill.description, id: skill.id, name: skill.name }],
        },
      }),
  };
}

async function placeLessonsCase(): Promise<WriterCase> {
  const [chapter, lesson] = await Promise.all([libraryChapterFixture(), libraryLessonFixture()]);
  const plan = await planOnLesson(lesson.id);
  const tools = [{ essential: true, name: "Spreadsheet (Google Sheets or Excel)" }];

  return {
    expectWritten: async () => {
      await expect(
        prisma.chapterLesson.findMany({
          select: { lessonId: true },
          where: { chapterId: chapter.id },
        }),
      ).resolves.toStrictEqual([{ lessonId: lesson.id }]);

      await expect(
        prisma.chapter.findUniqueOrThrow({ where: { id: chapter.id } }),
      ).resolves.toMatchObject({ tools });
    },
    plan,
    root: lessonRoot(lesson.id),
    write: () => placeChapterLessons({ chapterId: chapter.id, lessonIds: [lesson.id], tools }),
  };
}

async function lessonSpecsCase(): Promise<WriterCase> {
  const workflowRunId = randomUUID();
  const chapter = await libraryChapterFixture();

  const lesson = await libraryLessonFixture({
    homeChapterId: chapter.id,
    specRunId: workflowRunId,
    specStatus: "running",
  });

  await chapterLessonFixture({ chapterId: chapter.id, lessonId: lesson.id, position: 0 });
  const plan = await planOnLesson(lesson.id);
  const word = uniqueWord();
  const spec = temperatureSpec();

  const split = {
    ...spec,
    skills: spec.skills.map((skill) => ({ ...skill, name: `${skill.name} ${word}` })),
    title: `Temperatures, part two ${word}`,
  };

  mockSearchTerms([uniqueWord()]);
  mockDecision(null);

  return {
    expectWritten: async () => {
      await expect(readLesson(lesson.id)).resolves.toMatchObject({ specStatus: "completed" });

      await expect(prisma.chapterLesson.count({ where: { chapterId: chapter.id } })).resolves.toBe(
        2,
      );
    },
    plan,
    root: lessonRoot(lesson.id),
    write: () =>
      saveLessonSpecs({
        homeChapterId: chapter.id,
        lessonId: lesson.id,
        provenance: DATED_PROVENANCE,
        scope: SCOPE,
        specs: [spec, split],
        workflowRunId,
      }),
  };
}

async function attachCase(): Promise<WriterCase> {
  const [course, chapter, lesson, tag] = await Promise.all([
    courseFixture(),
    libraryChapterFixture(),
    libraryLessonFixture(),
    skillFixture(),
  ]);

  await chapterLessonFixture({ chapterId: chapter.id, lessonId: lesson.id });
  const plan = await learnerPlan({ goal: { primaryCourseId: course.id } });

  return {
    expectWritten: async () => {
      await expect(
        prisma.courseChapter.count({ where: { chapterId: chapter.id, courseId: course.id } }),
      ).resolves.toBe(1);

      await expect(
        prisma.chapterSkill.count({ where: { chapterId: chapter.id, skillId: tag.id } }),
      ).resolves.toBe(1);
    },
    plan,
    root: lessonRoot(lesson.id),
    write: () =>
      attachChapterToCourse({
        chapterId: chapter.id,
        courseId: course.id,
        level: "beginner",
        position: 0,
        skillIds: [tag.id],
      }),
  };
}

async function earlyOutlineCase(): Promise<WriterCase> {
  const [course, chapter, lesson] = await Promise.all([
    courseFixture(),
    libraryChapterFixture({ outlineStatus: "failed" }),
    libraryLessonFixture(),
  ]);

  await Promise.all([
    courseChapterFixture({
      chapterId: chapter.id,
      courseId: course.id,
      level: "beginner",
      position: 0,
    }),
    chapterLessonFixture({ chapterId: chapter.id, lessonId: lesson.id }),
  ]);

  const plan = await learnerPlan({ goal: { primaryCourseId: course.id } });

  return {
    expectWritten: () =>
      expect(prisma.courseChapter.count({ where: { courseId: course.id } })).resolves.toBe(0),
    plan,
    root: lessonRoot(lesson.id),
    write: () =>
      findEarlyOutlineChapter({ courseId: course.id, level: "beginner", nextPosition: 0 }),
  };
}

async function teachingChaptersCase(): Promise<WriterCase> {
  const [course, chapter, skill] = await Promise.all([
    courseFixture(),
    libraryChapterFixture(),
    skillFixture(),
  ]);

  const plan = await learnerPlan({ plan: { sourceSkillIds: [skill.id] } });

  return {
    expectWritten: () =>
      expect(
        prisma.chapterSkill.count({ where: { chapterId: chapter.id, skillId: skill.id } }),
      ).resolves.toBe(1),
    plan,
    root: skillRoot(skill.id),
    write: () =>
      tagTeachingChapters({
        courseId: course.id,
        tags: [{ chapterId: chapter.id, skillIds: [skill.id] }],
      }),
  };
}

async function continuationsCase(): Promise<WriterCase> {
  const [course, first, second, continuation, lesson] = await Promise.all([
    courseFixture(),
    libraryChapterFixture(),
    libraryChapterFixture(),
    libraryChapterFixture(),
    libraryLessonFixture(),
  ]);

  await Promise.all([
    ...[first, second, continuation].map((chapter, position) =>
      courseChapterFixture({ chapterId: chapter.id, courseId: course.id, position }),
    ),
    chapterLessonFixture({ chapterId: second.id, lessonId: lesson.id }),
  ]);

  const plan = await planOnLesson(lesson.id);

  return {
    expectWritten: () =>
      expect(
        prisma.courseChapter.findMany({
          orderBy: { position: "asc" },
          select: { chapterId: true },
          where: { courseId: course.id },
        }),
      ).resolves.toStrictEqual([first, continuation, second].map(({ id }) => ({ chapterId: id }))),
    plan,
    root: lessonRoot(lesson.id),
    write: () =>
      placeChaptersAfter({
        courseId: course.id,
        level: "beginner",
        moves: [{ afterChapterId: first.id, chapterId: continuation.id }],
      }),
  };
}

async function drillsCase(): Promise<WriterCase> {
  const [skill, law] = await Promise.all([
    skillFixture(),
    sourceFixture({ language: "pt", title: "Lei nº 8.112, de 11 de dezembro de 1990" }),
  ]);

  const drill = await itemFixture({
    format: "trueFalse",
    language: "pt",
    skillId: skill.id,
    sourceCitation: "Lei nº 8.112, Art. 13",
    sourceId: law.id,
  });

  const plan = await learnerPlan({ plan: { sourceSkillIds: [skill.id] } });
  const provenance = generatedProvenance();

  return {
    expectWritten: () =>
      expect(prisma.item.findUniqueOrThrow({ where: { id: drill.id } })).resolves.toMatchObject({
        runId: `${provenance.runId}:0`,
      }),
    plan,
    root: skillRoot(skill.id),
    write: () =>
      replaceFlaggedDrills({
        drills: [
          keyChecked({
            context: null,
            difficulty: "medium",
            format: "trueFalse",
            image: null,
            isTrue: true,
            misconception: null,
            reason: "O art. 13 fixa trinta dias para a posse.",
            reference: "Art. 13",
            statement: "A posse ocorrerá no prazo de trinta dias contados da publicação do ato.",
            visual: null,
          }),
        ],
        group: {
          article: {
            reference: "Art. 13",
            text: "Art. 13. A posse ocorrerá no prazo de trinta dias contados da publicação do ato de provimento.",
          },
          citation: "Lei nº 8.112, Art. 13",
          country: null,
          format: "trueFalse",
          itemIds: [drill.id],
          language: "pt",
          law: { shortName: "Lei nº 8.112", title: law.title, url: law.url },
          practitioner: false,
          preparedAt: new Date(),
          sourceHash: law.contentHash,
          sourceId: law.id,
          style: "cebraspe",
        },
        provenance,
      }),
  };
}

async function retireRewrittenCase(): Promise<WriterCase> {
  const skill = await skillFixture();
  const question = await itemFixture({ skillId: skill.id });
  const plan = await learnerPlan({ plan: { sourceSkillIds: [skill.id] } });

  return {
    expectWritten: () =>
      expect(prisma.item.findUniqueOrThrow({ where: { id: question.id } })).resolves.toMatchObject({
        retiredAt: expect.any(Date),
      }),
    plan,
    root: skillRoot(skill.id),
    write: () => retireRewrittenItems({ itemIds: [question.id], preparedAt: new Date() }),
  };
}

async function retiredQuestionCase(): Promise<WriterCase> {
  const [lesson, skill] = await Promise.all([libraryLessonFixture(), skillFixture()]);
  const question = await itemFixture({ skillId: skill.id });
  const retiredAt = new Date(Date.now() - MS_PER_WEEK - MS_PER_DAY);
  await libraryStepFixture({ itemId: question.id, lessonId: lesson.id, retiredAt });
  const plan = await learnerPlan({ plan: { sourceSkillIds: [skill.id] } });

  return {
    expectWritten: () =>
      expect(
        prisma.item.findUniqueOrThrow({ select: { retiredAt: true }, where: { id: question.id } }),
      ).resolves.toStrictEqual({ retiredAt: expect.any(Date) }),
    plan,
    root: skillRoot(skill.id),
    write: () => deleteRetiredSteps(),
  };
}

async function pictureCase(): Promise<WriterCase> {
  const [asset, skill] = await Promise.all([mediaAssetFixture(), skillFixture()]);
  const question = await itemFixture({ mediaAssetId: asset.id, skillId: skill.id });
  const plan = await learnerPlan({ plan: { sourceSkillIds: [skill.id] } });

  return {
    expectWritten: () =>
      expect(
        prisma.item.findUniqueOrThrow({ select: { retiredAt: true }, where: { id: question.id } }),
      ).resolves.toStrictEqual({ retiredAt: expect.any(Date) }),
    plan,
    root: skillRoot(skill.id),
    write: () => removeImageAsset({ assetId: asset.id }),
  };
}

async function listeningCase(): Promise<WriterCase> {
  const [set, skill] = await Promise.all([listeningSetFixture(), skillFixture()]);
  await itemFixture({ setId: set.id, skillId: skill.id });
  const plan = await learnerPlan({ plan: { sourceSkillIds: [skill.id] } });

  await mediaAssetFixture({
    kind: "audio",
    reuseKey: getListeningAudioKey(listeningContentSchema.parse(set.content)),
  });

  return {
    expectWritten: () =>
      expect(prisma.itemSet.findUniqueOrThrow({ where: { id: set.id } })).resolves.toMatchObject({
        mediaAssetId: expect.any(String),
      }),
    plan,
    root: skillRoot(skill.id),
    write: () => prepareListeningRecording(set.id),
  };
}

async function graphRepairCase(): Promise<WriterCase> {
  const [blueprint, course, reading, math] = await Promise.all([
    choiceBlueprintFixture(),
    courseFixture(),
    skillFixture({ language: "pt", name: `Ler textos ${uniqueWord()}` }),
    skillFixture({ language: "pt", name: `Resolver problemas ${uniqueWord()}` }),
  ]);

  const graph = {
    skills: [
      { area: LANGUAGES, skill: reading },
      { area: MATH, skill: math },
    ].map(({ area, skill }) => ({
      area,
      courseIds: [course.id],
      lessons: 3,
      name: skill.name,
      round: 0,
      skillId: skill.id,
      topics: [`Leitura: ${area}`],
      weight: 4,
    })),
  };

  await prisma.examSkillGraph.create({
    data: {
      examBlueprintId: blueprint.id,
      generatedAt: new Date(),
      graph,
      language: blueprint.language,
      model: "test/fixture",
      promptVersion: "test",
      runId: randomUUID(),
    },
  });

  const plan = await examPlan(blueprint.id);
  const word = uniqueWord();

  mockSearchTerms([uniqueWord()]);
  mockDecision(null);

  vi.mocked(checkCoverage).mockResolvedValue({
    data: {
      examWeights: [],
      missing: [ENGLISH, SPANISH].map((area) => ({
        area,
        description: `Read short texts in ${area}`,
        estimatedLessons: 4,
        examWeight: 2,
        name: `Ler textos em ${area} ${word}`,
        prerequisites: [reading.id],
        topics: [`Leitura: ${area}`],
      })),
      placements: [],
    },
    provenance: generatedProvenance(),
  } as unknown as Awaited<ReturnType<typeof checkCoverage>>);

  return {
    expectWritten: async () => {
      const stored = await prisma.examSkillGraph.findFirstOrThrow({
        where: { examBlueprintId: blueprint.id },
      });

      expect(parsePlanGraph(stored.graph).skills).toHaveLength(4);
    },
    plan,
    root: blueprintRoot(blueprint.id),
    write: () =>
      addCoveredExamSkills({ examBlueprintId: blueprint.id, language: blueprint.language }),
  };
}

async function graphResetCase(): Promise<WriterCase> {
  const [blueprint, admin] = await Promise.all([
    examBlueprintFixture(),
    userFixture({ role: "admin" }),
  ]);

  await prisma.examSkillGraph.create({
    data: {
      examBlueprintId: blueprint.id,
      generatedAt: new Date(),
      graph: { skills: [] },
      language: blueprint.language,
      model: "test/fixture",
      promptVersion: "test",
      runId: randomUUID(),
    },
  });

  const plan = await examPlan(blueprint.id);

  mockAdminSession(admin.id);
  const key = await passkeyFixture(admin.id);

  const approval = await approvalFor(key, (signed) =>
    resetExamSkillGraphForAdmin({ approval: signed, examBlueprintId: blueprint.id }),
  );

  return {
    expectWritten: () =>
      expect(
        prisma.examSkillGraph.findFirst({ where: { examBlueprintId: blueprint.id } }),
      ).resolves.toBeNull(),
    plan,
    root: blueprintRoot(blueprint.id),
    write: () => resetExamSkillGraphForAdmin({ approval, examBlueprintId: blueprint.id }),
  };
}

async function sharedGraphCase(): Promise<WriterCase> {
  const [blueprint, course, skill] = await Promise.all([
    examBlueprintFixture({ language: "pt" }),
    courseFixture({ visibility: "public" }),
    skillFixture(),
  ]);

  const plan = await examPlan(blueprint.id);
  const inputs = await loadGoalCurriculumInputs(plan.goalId);
  const provenance = { ...DATED_PROVENANCE, runId: randomUUID() };

  if (!inputs) {
    throw new Error("The goal's curriculum inputs couldn't be read.");
  }

  return {
    expectWritten: () =>
      expect(
        prisma.examSkillGraph.findFirst({ where: { examBlueprintId: blueprint.id } }),
      ).resolves.toMatchObject({ runId: provenance.runId }),
    plan,
    root: blueprintRoot(blueprint.id),
    write: () =>
      saveExamSkillGraph({
        graph: {
          skills: [
            {
              area: "Immunology",
              courseIds: [course.id],
              lessons: 3,
              name: skill.name,
              round: 0,
              skillId: skill.id,
              weight: 3,
            },
          ],
        },
        inputs,
        provenance,
        scope: { ...SCOPE, generalGoal: "Immunology board exam", language: "pt" },
      }),
  };
}

async function topicFrequencyCase(): Promise<WriterCase> {
  const blueprint = await examBlueprintFixture();
  const plan = await examPlan(blueprint.id);

  return {
    expectWritten: () =>
      expect(
        prisma.examBlueprint.findUniqueOrThrow({ where: { id: blueprint.id } }),
      ).resolves.toMatchObject({ structure: { pastTopicFrequency: { subjects: [] } } }),
    plan,
    root: blueprintRoot(blueprint.id),
    write: () => recordTopicFrequency({ examBlueprintId: blueprint.id, subjects: [] }),
  };
}

const CITATION = { passage: "Matemática: 45 questões", sourceId: "notice" };
const MATH_SUBJECT = "Matemática";

async function subjectQuestionsCase(): Promise<WriterCase> {
  const blueprint = await examBlueprintFixture({
    structure: examStructureSchema.parse({
      formats: [],
      mock: null,
      rules: [],
      subjects: [
        { citation: CITATION, name: MATH_SUBJECT, questions: null, topics: [], weight: null },
      ],
    }),
  });

  const plan = await examPlan(blueprint.id);

  return {
    expectWritten: () =>
      expect(
        prisma.examBlueprint.findUniqueOrThrow({ where: { id: blueprint.id } }),
      ).resolves.toMatchObject({
        structure: { pastQuestions: { subjects: [{ name: MATH_SUBJECT, questions: 45 }] } },
      }),
    plan,
    root: blueprintRoot(blueprint.id),
    write: () =>
      recordSubjectQuestions({
        board: "Inep",
        edition: "2025",
        examBlueprintId: blueprint.id,
        questions: [45],
        source: { title: null, url: "https://example.test/questions-2025" },
        subjects: [MATH_SUBJECT],
      }),
  };
}

const EXAM_DAYS_ORDER = "Расписание ЕГЭ в 2027 году\n3 июня 2027 года (четверг) – физика";

async function examDaysCase(): Promise<WriterCase> {
  const [blueprint, order] = await Promise.all([
    examBlueprintFixture({
      edition: {
        check: null,
        citations: [],
        dates: [],
        noticeUrl: null,
        questionCount: null,
        sourceHash: null,
        timeZone: null,
        year: 2027,
      },
      language: "ru",
    }),
    sourceFixture({
      extractedText: EXAM_DAYS_ORDER,
      url: `https://obrnadzor.gov.ru/orders/${randomUUID()}.pdf`,
    }),
  ]);

  const plan = await examPlan(blueprint.id);
  const passage = "ЕГЭ в 2027 году … 3 июня 2027 года (четверг) – физика";

  return {
    expectWritten: () =>
      expect(
        prisma.examBlueprint.findUniqueOrThrow({ where: { id: blueprint.id } }),
      ).resolves.toMatchObject({ edition: { dates: [{ date: "2027-06-03", kind: "exam" }] } }),
    plan,
    root: blueprintRoot(blueprint.id),
    write: () =>
      recordExamDays({
        examBlueprintId: blueprint.id,
        finding: {
          dates: [{ date: "2027-06-03", label: "Физика", passage }],
          oneDatePerCandidate: false,
          source: { title: "Расписание ЕГЭ", url: "https://obrnadzor.gov.ru/order.pdf" },
          status: "official",
        },
        sourceId: order.id,
      }),
  };
}

const HANGUL = {
  canDo: "Read and say four Hangul vowels and consonants",
  description: "Read the letters every Korean syllable block is built from.",
  intro: [{ text: "Letters stack into one block per syllable.", title: "Blocks, not a line" }],
  letters: [
    ["ㅏ", "a", "아"],
    ["ㅓ", "eo", "어"],
    ["ㄱ", "g/k", "가"],
    ["ㄴ", "n", "나"],
  ].map(([symbol = "", readingAid = "", audioText = ""]) => ({
    audioText,
    forms: [],
    pronunciation: `Like ${readingAid}.`,
    readingAid,
    symbol,
  })),
  summary: ["Each block is one syllable."],
  title: "Your first Hangul",
};

async function alphabetCase(): Promise<WriterCase> {
  const workflowRunId = randomUUID();

  const [lesson, user] = await Promise.all([
    libraryLessonFixture({
      contentRunId: workflowRunId,
      contentStatus: "running",
      identityKey: getAlphabetIdentityKey("ko-KR"),
      language: `x${randomUUID().slice(0, 8)}`,
      targetLanguage: "ko-KR",
    }),
    userFixture(),
  ]);

  const plan = await planOnLesson(lesson.id);

  return {
    expectWritten: () =>
      expect(readLesson(lesson.id)).resolves.toMatchObject({
        contentStatus: "completed",
        title: HANGUL.title,
      }),
    plan,
    root: lessonRoot(lesson.id),
    write: () =>
      publishAlphabetLesson({
        audioUrls: {},
        lesson: HANGUL,
        lessonId: lesson.id,
        provenance: DATED_PROVENANCE,
        userId: user.id,
        workflowRunId,
      }),
  };
}

async function writeFix({
  changes,
  unit,
}: {
  changes: StoredChange[];
  unit: { id: string; kind: ContentFixUnit };
}) {
  const decider = await userFixture({ role: "admin" });

  // Applying a fix owes its follow-ups to the fix's approver, as a real approval does.
  const fix = await appliedFixFixture({
    changes,
    deciderId: decider.id,
    unit: unit.kind,
    unitId: unit.id,
  });

  return writePlanInputs(async (tx) => {
    await lockFixPlans(tx, changes);
    await lockFixRows(tx, { changes, unit });

    await applyFixChanges(tx, {
      changes,
      context: { fixId: fix.id, media: new Map(), now: new Date() },
      unit,
    });
  });
}

async function lessonEstimateFixCase(): Promise<WriterCase> {
  const spec = temperatureSpec();

  const lesson = await libraryLessonFixture({
    contentStatus: "completed",
    estimatedMinutes: spec.estimatedMinutes,
    spec,
  });

  const plan = await planOnLesson(lesson.id);

  const screens = spec.screens.flatMap((screen) =>
    screen.kind === "workedExample" ? [screen, screen, screen] : [screen],
  );

  const resolved = await prepareProposedChange(
    prisma,
    { id: lesson.id, model: "Lesson", setPlan: { ...spec, screens } },
    STAFF_SCOPE,
  );

  if (!resolved.ok) {
    throw new Error(resolved.problem);
  }

  const changes = contentFixChangesSchema.parse([resolved.stored]);

  return {
    expectWritten: async () => {
      await expect(
        prisma.lesson.findUniqueOrThrow({ where: { id: lesson.id } }),
      ).resolves.toMatchObject({ estimatedMinutes: 5 });
    },
    plan,
    root: lessonRoot(lesson.id),
    write: () => writeFix({ changes, unit: resolved.unit }),
  };
}

async function lessonScreenItemFixCase(): Promise<WriterCase> {
  const { lesson, skill } = await publishedLesson();
  const plan = await learnerPlan({ plan: { sourceSkillIds: [skill.id] } });
  const numeric = writtenTemperatureLesson().screens.find((screen) => screen.kind === "mathCheck");

  if (numeric?.kind !== "mathCheck") {
    throw new Error("Expected a numeric screen");
  }

  const { context, correctReason, math, question } = numeric;

  const resolved = await prepareProposedChange(
    prisma,
    {
      id: lesson.id,
      model: "Lesson",
      setScreens: {
        screens: [
          { kind: "check", numeric: { context, correctReason, math, question }, skillId: skill.id },
        ],
        version: 1,
      },
    },
    STAFF_SCOPE,
  );

  if (!resolved.ok) {
    throw new Error(resolved.problem);
  }

  const changes = contentFixChangesSchema.parse([resolved.stored]);

  return {
    expectWritten: () =>
      expect(prisma.item.count({ where: { skillId: skill.id } })).resolves.toBe(1),
    plan,
    root: skillRoot(skill.id),
    write: () => writeFix({ changes, unit: resolved.unit }),
  };
}

async function textFixCase(
  kind: "chapter" | "lesson",
  field: "title" | "description" | "summary",
): Promise<WriterCase & { planIds: string[] }> {
  const iconId = randomUUID();

  const [lesson, chapter, skill, unrelated] = await Promise.all([
    libraryLessonFixture({
      summary: { ideas: [{ iconId, label: "Old idea", text: "Old map" }], shape: "hub" },
    }),
    libraryChapterFixture(),
    skillFixture(),
    learnerPlan(),
  ]);

  await Promise.all([
    chapterLessonFixture({ chapterId: chapter.id, lessonId: lesson.id }),
    chapterSkillFixture({ chapterId: chapter.id, skillId: skill.id }),
  ]);

  const [plan, direct] = await Promise.all([
    learnerPlan({ plan: { sourceSkillIds: [skill.id] } }),
    planOnLesson(lesson.id),
  ]);

  const unit = { id: kind === "chapter" ? chapter.id : lesson.id, kind };

  const after =
    field === "summary"
      ? { ideas: [{ iconId, label: "Fixed idea", text: "Fixed map" }], shape: "hub" }
      : "Fixed text";

  const before =
    field === "summary" ? lesson.summary : (kind === "chapter" ? chapter : lesson)[field];

  const changes = contentFixChangesSchema.parse([
    {
      fields: [{ after, before, field }],
      id: unit.id,
      model: kind === "chapter" ? "Chapter" : "Lesson",
      op: "set",
    },
  ]);

  return {
    expectWritten: async () => {
      const row =
        kind === "chapter"
          ? await prisma.chapter.findUniqueOrThrow({ where: { id: unit.id } })
          : await prisma.lesson.findUniqueOrThrow({ where: { id: unit.id } });

      expect(row).toMatchObject({ [field]: after });

      await expect(
        prisma.plan.findUniqueOrThrow({ where: { id: direct.id } }),
      ).resolves.toMatchObject({
        inputVersion: direct.inputVersion,
        sourceVersion: direct.sourceVersion + 1,
      });

      await expect(
        prisma.plan.findUniqueOrThrow({ where: { id: unrelated.id } }),
      ).resolves.toMatchObject({
        inputVersion: unrelated.inputVersion,
        sourceVersion: unrelated.sourceVersion,
      });
    },
    plan,
    planIds: [plan.id, direct.id, unrelated.id],
    root: lessonRoot(lesson.id),
    write: () => writeFix({ changes, unit }),
  };
}

async function itemFixCase(op: "retire" | "unretire"): Promise<WriterCase> {
  const [skill, blueprint] = await Promise.all([skillFixture(), examBlueprintFixture()]);

  const item = await itemFixture({
    examBlueprintId: blueprint.id,
    retiredAt: op === "unretire" ? new Date() : null,
    skillId: skill.id,
  });

  const [plan, exam, unrelated] = await Promise.all([
    learnerPlan({ plan: { sourceSkillIds: [skill.id] } }),
    examPlan(blueprint.id),
    learnerPlan(),
  ]);

  return {
    expectWritten: async () => {
      await expect(
        prisma.item.findUniqueOrThrow({ where: { id: item.id } }),
      ).resolves.toMatchObject({ retiredAt: op === "retire" ? expect.any(Date) : null });

      await expect(
        prisma.plan.findUniqueOrThrow({ where: { id: exam.id } }),
      ).resolves.toMatchObject({
        inputVersion: exam.inputVersion,
        sourceVersion: exam.sourceVersion + 1,
      });

      await expect(
        prisma.plan.findUniqueOrThrow({ where: { id: unrelated.id } }),
      ).resolves.toMatchObject({
        inputVersion: unrelated.inputVersion,
        sourceVersion: unrelated.sourceVersion,
      });
    },
    plan,
    root: skillRoot(skill.id),
    write: () =>
      writeFix({
        changes: [{ id: item.id, model: "Item", op }],
        unit: { id: item.id, kind: "item" },
      }),
  };
}

async function itemContentCase(op: "replace" | "restore"): Promise<WriterCase> {
  const [skill, blueprint] = await Promise.all([skillFixture(), examBlueprintFixture()]);
  const item = await itemFixture({ examBlueprintId: blueprint.id, skillId: skill.id });

  const replacement = await itemFixture({
    examBlueprintId: blueprint.id,
    retiredAt: op === "restore" ? null : new Date(),
    skillId: skill.id,
  });

  const [plan, exam] = await Promise.all([
    learnerPlan({ plan: { sourceSkillIds: [skill.id] } }),
    examPlan(blueprint.id),
  ]);

  if (op === "restore") {
    await prisma.item.update({ data: { retiredAt: new Date() }, where: { id: item.id } });
  }

  const newId = randomUUID();

  const fields = [{ after: { question: "Fixed" }, before: { question: "Old" }, field: "content" }];

  const changes: Record<typeof op, StoredChange> = {
    replace: { fields, id: item.id, model: "Item", op: "replace", replacementId: newId },
    restore: { id: item.id, model: "Item", op: "restore", retires: replacement.id },
  };

  return {
    expectWritten: async () => {
      await expect(
        prisma.item.findUniqueOrThrow({ where: { id: item.id } }),
      ).resolves.toMatchObject({ retiredAt: op === "replace" ? expect.any(Date) : null });

      await expect(
        prisma.plan.findUniqueOrThrow({ where: { id: exam.id } }),
      ).resolves.toMatchObject({ sourceVersion: exam.sourceVersion + 1 });
    },
    plan,
    root: skillRoot(skill.id),
    write: () => writeFix({ changes: [changes[op]], unit: { id: item.id, kind: "item" } }),
  };
}

async function sharedFixCase(model: "Skill" | "ExamBlueprint" | "ItemSet"): Promise<WriterCase> {
  const skill = await skillFixture();

  const blueprint = await examBlueprintFixture({
    structure: { formats: [], mock: null, rules: [], subjects: [] },
  });

  const plan =
    model === "ExamBlueprint"
      ? await examPlan(blueprint.id)
      : await learnerPlan({ plan: { sourceSkillIds: [skill.id] } });

  const set = await itemSetFixture({ examBlueprintId: blueprint.id });
  const setPlan = model === "ItemSet" ? await examPlan(blueprint.id) : null;
  const item = await itemFixture({ setId: set.id, setPosition: 0, skillId: skill.id });

  const proposal = {
    ExamBlueprint: { id: blueprint.id, model: "ExamBlueprint", set: { name: "Corrected exam" } },
    ItemSet: {
      id: set.id,
      model: "ItemSet",
      replace: {
        content: textSetContent("Corrected passage"),
        questions: [{ content: item.content, id: item.id }],
      },
    },
    Skill: { id: skill.id, model: "Skill", set: { name: "Corrected skill" } },
  }[model];

  const prepared = await prepareProposedChange(prisma, proposal, STAFF_SCOPE);

  if (!prepared.ok) {
    throw new Error(prepared.problem);
  }

  const changes = contentFixChangesSchema.parse([prepared.stored]);

  return {
    expectWritten: async () => {
      if (setPlan) {
        await expect(
          prisma.plan.findUniqueOrThrow({ where: { id: setPlan.id } }),
        ).resolves.toMatchObject({ sourceVersion: setPlan.sourceVersion + 1 });
      }

      if (model === "Skill") {
        await expect(
          prisma.skill.findUniqueOrThrow({ where: { id: skill.id } }),
        ).resolves.toMatchObject({ name: "Corrected skill" });
      }

      if (model === "ExamBlueprint") {
        await expect(
          prisma.examBlueprint.findUniqueOrThrow({ where: { id: blueprint.id } }),
        ).resolves.toMatchObject({ name: "Corrected exam" });
      }

      if (model === "ItemSet") {
        await expect(
          prisma.item.findUniqueOrThrow({ where: { id: item.id } }),
        ).resolves.toMatchObject({ retiredAt: expect.any(Date) });
      }
    },
    plan,
    root: model === "ExamBlueprint" ? blueprintRoot(blueprint.id) : skillRoot(skill.id),
    write: () => writeFix({ changes, unit: prepared.unit }),
  };
}

async function structureFixCase(
  operation: "setSkills" | "setPrerequisites" | "setLessons" | "setChapters",
): Promise<WriterCase> {
  const [skill, other, lesson, chapter, course] = await Promise.all([
    skillFixture(),
    skillFixture(),
    libraryLessonFixture({ contentStatus: "completed" }),
    libraryChapterFixture(),
    courseFixture(),
  ]);

  await chapterLessonFixture({ chapterId: chapter.id, lessonId: lesson.id });
  await lessonSkillFixture({ lessonId: lesson.id, skillId: skill.id });
  const plan = await learnerPlan({ plan: { sourceSkillIds: [skill.id] } });
  const addedLesson = await libraryLessonFixture();

  const proposals = {
    setChapters: {
      id: course.id,
      model: "Course",
      setChapters: [{ area: null, chapterId: chapter.id, level: "beginner" }],
    },
    setLessons: { id: chapter.id, model: "Chapter", setLessons: [lesson.id, addedLesson.id] },
    setPrerequisites: { id: skill.id, model: "Skill", setPrerequisites: [other.id] },
    setSkills: { id: lesson.id, model: "Lesson", setSkills: [other.id] },
  };

  const resolved = await prepareProposedChange(prisma, proposals[operation], STAFF_SCOPE);

  if (!resolved.ok) {
    throw new Error(resolved.problem);
  }

  const changes = contentFixChangesSchema.parse([resolved.stored]);

  return {
    expectWritten: async () => {},
    plan,
    root: skillRoot(skill.id),
    write: () => writeFix({ changes, unit: resolved.unit }),
  };
}

async function companyFixCase(
  operation: "Chapter archive" | "Lesson archive" | "Lesson create",
  { restores = false }: { restores?: boolean } = {},
): Promise<WriterCase> {
  const world = await companyWorld();
  const skillId = world.answer.lessons[1]?.skillId ?? "";

  const resolved = await prepareProposedChange(prisma, companyChange(operation, world), {
    kind: "company",
    organizationId: world.organizationId,
    seesTeam: true,
  });

  if (!resolved.ok) {
    throw new Error(resolved.problem);
  }

  const { unit } = resolved;
  const changes = contentFixChangesSchema.parse([resolved.stored]);

  if (restores) {
    await writeFix({ changes, unit });
  }

  return {
    expectWritten: async () => {},
    plan: await learnerPlan({ plan: { sourceSkillIds: [skillId] } }),
    root: skillRoot(skillId),
    write: () =>
      writeFix({
        changes: restores
          ? contentFixChangesSchema.parse(changes.map((change) => ({ ...change, op: "restore" })))
          : changes,
        unit,
      }),
  };
}

async function approvedRewriteCase(write: "open" | "restore"): Promise<WriterCase> {
  const { lesson, skill } = await publishedLesson();
  const chapter = await libraryChapterFixture();
  const course = await courseFixture();
  await courseChapterFixture({ chapterId: chapter.id, courseId: course.id });
  await chapterLessonFixture({ chapterId: chapter.id, lessonId: lesson.id });

  const fix = await appliedFixFixture({ changes: [], unit: "lesson", unitId: lesson.id });
  const rewrite = { fixId: fix.id, lessonId: lesson.id };
  const earlier = write === "restore" ? await openLessonRewrite(rewrite) : null;

  return {
    expectWritten: () =>
      expect(readLesson(lesson.id)).resolves.toMatchObject({
        contentStatus: write === "open" ? "failed" : "completed",
      }),
    plan: await learnerPlan({ plan: { sourceSkillIds: [skill.id] } }),
    root: lessonRoot(lesson.id),
    write: () =>
      earlier ? restoreEarlierLesson({ earlier, lessonId: lesson.id }) : openLessonRewrite(rewrite),
  };
}

async function leaverCase(): Promise<WriterCase> {
  const [organization, user] = await Promise.all([organizationFixture(), userFixture()]);
  const userId = user.id;
  const own = { ownerId: userId, visibility: "private" } as const;

  const taught = await skillFixture({ organizationId: organization.id, visibility: "private" });

  const mistake = await prisma.mistake.create({
    data: { skillId: taught.id, snapshot: {}, userId },
  });

  const [skill, lesson, goal] = await Promise.all([
    skillFixture({ ...own, id: mistake.id }),
    libraryLessonFixture(own),
    goalFixture({ userId }),
  ]);

  const plan = await planFixture({ goalId: goal.id });

  await Promise.all([
    lessonSkillFixture({ lessonId: lesson.id, skillId: skill.id }),
    planItemFixture({ lessonId: lesson.id, planId: plan.id }),
  ]);

  return {
    expectWritten: () => expect(prisma.lesson.count({ where: { id: lesson.id } })).resolves.toBe(0),
    plan,
    root: lessonRoot(lesson.id),
    write: () =>
      prisma.$transaction((tx) =>
        endTeamStudy(tx, { organizationId: organization.id, userIds: [userId] }),
      ),
  };
}

async function graphFixCase(): Promise<WriterCase> {
  const blueprint = await examBlueprintFixture();
  const skill = await skillFixture({ language: blueprint.language });
  const plan = await examPlan(blueprint.id);

  const graph = {
    skills: [
      { area: null, lessons: 1, name: skill.name, round: 0, skillId: skill.id, weight: null },
    ],
  };

  const row = await prisma.examSkillGraph.create({
    data: {
      ...DATED_PROVENANCE,
      examBlueprintId: blueprint.id,
      graph,
      language: blueprint.language,
    },
  });

  const resolved = await prepareProposedChange(
    prisma,
    {
      id: row.id,
      model: "ExamSkillGraph",
      setGraph: {
        graph: { ...graph, skills: graph.skills.map((entry) => ({ ...entry, lessons: 2 })) },
      },
    },
    STAFF_SCOPE,
  );

  if (!resolved.ok) {
    throw new Error(resolved.problem);
  }

  return {
    expectWritten: async () => {},
    plan,
    root: blueprintRoot(blueprint.id),
    write: () =>
      writeFix({ changes: contentFixChangesSchema.parse([resolved.stored]), unit: resolved.unit }),
  };
}

const WRITER_CASES: Record<string, Record<string, () => Promise<WriterCase>>> = {
  "brands/changes/approved-rewrites.ts": {
    "open an approved lesson": () => approvedRewriteCase("open"),
    "put the earlier lesson back": () => approvedRewriteCase("restore"),
  },
  "brands/team/_utils/end-team-study.ts": { "leave a team": leaverCase },
  "content-fixes/handlers/company-content-archive.ts": {
    "archive a chapter": () => companyFixCase("Chapter archive"),
    "archive a lesson": () => companyFixCase("Lesson archive"),
    "restore a chapter": () => companyFixCase("Chapter archive", { restores: true }),
    "restore a lesson": () => companyFixCase("Lesson archive", { restores: true }),
  },
  "content-fixes/handlers/company-outline.ts": {
    "add a lesson": () => companyFixCase("Lesson create"),
  },
  "content-fixes/handlers/exam-facts.ts": { blueprintSet: () => sharedFixCase("ExamBlueprint") },
  "content-fixes/handlers/item-content.ts": {
    "replace item": () => itemContentCase("replace"),
    "restore replaced item": () => itemContentCase("restore"),
  },
  "content-fixes/handlers/item-set.ts": { itemSetReplace: () => sharedFixCase("ItemSet") },
  "content-fixes/handlers/lesson-plan.ts": { estimate: lessonEstimateFixCase },
  "content-fixes/handlers/lesson-screens/apply.ts": { numeric: lessonScreenItemFixCase },
  "content-fixes/handlers/practice.ts": {
    "restore item": () => itemFixCase("unretire"),
    "retire item": () => itemFixCase("retire"),
  },
  "content-fixes/handlers/shared-text.ts": { skillSet: () => sharedFixCase("Skill") },
  "content-fixes/handlers/structure-graphs.ts": { examGraph: graphFixCase },
  "content-fixes/handlers/structure-placements.ts": {
    chapters: () => structureFixCase("setChapters"),
    lessons: () => structureFixCase("setLessons"),
  },
  "content-fixes/handlers/structure-skills.ts": {
    memberships: () => structureFixCase("setSkills"),
    prerequisites: () => structureFixCase("setPrerequisites"),
  },
  "content-fixes/handlers/text-rows.ts": {
    "chapter title": () => textFixCase("chapter", "title"),
    "lesson title": () => textFixCase("lesson", "title"),
  },
  "library/chapters/attach-course-chapter.ts": { attachChapterToCourse: attachCase },
  "library/curriculum/early-outline-chapter.ts": { findEarlyOutlineChapter: earlyOutlineCase },
  "library/curriculum/exam-graph-repair.ts": { saveReconciledExamGraph: graphRepairCase },
  "library/curriculum/exam-skill-graph-reset.ts": { resetExamSkillGraphForAdmin: graphResetCase },
  "library/curriculum/place-chapters-after.ts": { placeChaptersAfter: continuationsCase },
  "library/curriculum/reusable-curriculum.ts": { saveExamSkillGraph: sharedGraphCase },
  "library/curriculum/save-lesson-specs.ts": { saveLessonSpecs: lessonSpecsCase },
  "library/curriculum/teaching-chapters.ts": { tagTeachingChapters: teachingChaptersCase },
  "library/exams/record-exam-days.ts": { recordExamDays: examDaysCase },
  "library/exams/record-subject-questions.ts": { recordSubjectQuestions: subjectQuestionsCase },
  "library/exams/record-topic-frequency.ts": { recordTopicFrequency: topicFrequencyCase },
  "library/generation/hold-back-lesson.ts": { holdBackLessonDraft: holdBackCase },
  "library/items/create-items.ts": { createItems: itemsCase },
  "library/items/past-questions.ts": { savePastQuestions: pastQuestionsCase },
  "library/items/write-writing-item.ts": { writeWritingItem: writingPromptCase },
  "library/language/alphabet/write-alphabet-lesson.ts": { publishAlphabetLesson: alphabetCase },
  "library/lessons/_utils/save-lesson-content.ts": {
    "publishStagedLessonVersion (a math item's skill)": stagedMathItemCase,
    "saveLessonContent (a math item's skill)": mathItemCase,
    "saveLessonContent (the lesson)": publishLessonCase,
    "stageLessonVersion (the lesson)": lessonVersionCase,
  },
  "library/lessons/create-library-lesson.ts": { createLibraryLesson: newLessonCase },
  "library/lessons/lesson-versions.ts": {
    "deleteRetiredSteps (a question only deleted screens asked)": retiredQuestionCase,
  },
  "library/lessons/place-chapter-lessons.ts": { placeChapterLessons: placeLessonsCase },
  "library/lessons/redraft-set-aside-lesson.ts": { releaseSetAsideLesson: redraftCase },
  "library/listening/voice-listening-set.ts": { prepareListeningRecording: listeningCase },
  "library/media/check-image-asset.ts": { removeImageAsset: pictureCase },
  "library/quality/set-aside-published-lesson.ts": { setAsidePublishedLesson: setAsideCase },
  "library/review-flags/flagged-items.ts": { retireRewrittenItems: retireRewrittenCase },
  "library/review-flags/rewrite-flagged-drills.ts": { replaceFlaggedDrills: drillsCase },
};

const CASES = Object.entries(WRITER_CASES).flatMap(([file, cases]) =>
  Object.entries(cases).map(([name, build]) => ({ build, file, name })),
);

describe("content fixes to what plans don't read", () => {
  it.each([["lesson", "description"]] as const)(
    "leave plans alone when they change a %s %s",
    async (kind, field) => {
      const { planIds, write } = await textFixCase(kind, field);

      const versions = () =>
        prisma.plan.findMany({
          orderBy: { id: "asc" },
          select: { inputVersion: true, sourceVersion: true },
          where: { id: { in: planIds } },
        });

      const before = await versions();
      await write();

      await expect(versions()).resolves.toStrictEqual(before);
    },
  );

  it("leave plans alone when a practice question is reworded in place", async () => {
    const [skill, blueprint] = await Promise.all([skillFixture(), examBlueprintFixture()]);
    const item = await itemFixture({ examBlueprintId: blueprint.id, skillId: skill.id });

    const [plan, exam] = await Promise.all([
      learnerPlan({ plan: { sourceSkillIds: [skill.id] } }),
      examPlan(blueprint.id),
    ]);

    const versions = () =>
      prisma.plan.findMany({
        orderBy: { id: "asc" },
        select: { inputVersion: true, sourceVersion: true },
        where: { id: { in: [plan.id, exam.id] } },
      });

    const before = await versions();

    await writeFix({
      changes: [
        {
          fields: [{ after: { question: "Fixed" }, before: { question: "Old" }, field: "content" }],
          id: item.id,
          model: "Item",
          op: "set",
        },
      ],
      unit: { id: item.id, kind: "item" },
    });

    await expect(prisma.item.findUniqueOrThrow({ where: { id: item.id } })).resolves.toMatchObject({
      content: { question: "Fixed" },
    });

    await expect(versions()).resolves.toStrictEqual(before);
  });
});

describe("plan source writers lock what plans read and mark them", () => {
  it("has a case for every writer the registry says marks", () => {
    const marking = Object.entries(REGISTRY).flatMap(([file, entries]) =>
      entries.some((entry) => entry.verdict === "marks") ? [file] : [],
    );

    expect(Object.keys(WRITER_CASES).toSorted()).toStrictEqual(marking.toSorted());
  });

  it.each(CASES)("$name ($file)", async ({ build }) => {
    const writer = await build();

    await expect(writeWhileRead(writer)).resolves.toStrictEqual({
      inputVersion: writer.plan.inputVersion + (writer.inputMarks ?? 0),
      sourceVersion: writer.plan.sourceVersion + (writer.marks ?? 1),
    });
  });
});

describe(resolvePlanInputDependents, () => {
  it("finds a plan that registered only the tag of a lesson's chapter, from the lesson or the chapter", async () => {
    const [chapter, lesson, taught, tag] = await Promise.all([
      libraryChapterFixture(),
      libraryLessonFixture(),
      skillFixture(),
      skillFixture(),
    ]);

    await Promise.all([
      chapterLessonFixture({ chapterId: chapter.id, lessonId: lesson.id }),
      lessonSkillFixture({ lessonId: lesson.id, skillId: taught.id }),
      chapterSkillFixture({ chapterId: chapter.id, skillId: tag.id }),
    ]);

    const plan = await learnerPlan({ plan: { sourceSkillIds: [tag.id] } });

    await expect(
      resolvePlanInputDependents(prisma, { lessonIds: [lesson.id] }),
    ).resolves.toStrictEqual([plan.id]);

    await expect(
      resolvePlanInputDependents(prisma, { chapterIds: [chapter.id] }),
    ).resolves.toStrictEqual([plan.id]);
  });
});

const UNSTATED_OPTIONS = examStructureSchema.parse({
  formats: [
    { citation: CITATION, description: "Múltipla escolha", kind: "multipleChoice", options: null },
  ],
  mock: {
    adaptive: false,
    citations: [],
    order: null,
    scoring: { description: "Each correct answer earns one point", method: "raw" },
    sections: [{ day: 1, kind: "objective", minutes: 120, name: MATH_SUBJECT, questions: 45 }],
    timeLimitMinutes: 120,
    totalQuestions: 45,
  },
  rules: [],
  subjects: [
    {
      citation: CITATION,
      name: MATH_SUBJECT,
      questions: 45,
      topics: ["Porcentagem"],
      weight: null,
    },
  ],
});

describe(recordChoiceOptions, () => {
  it("leaves what a plan of the exam plans from as it was", async () => {
    const now = new Date();

    const [user, skill, blueprint] = await Promise.all([
      userFixture(),
      skillFixture({ language: "pt" }),
      examBlueprintFixture({ language: "pt", structure: UNSTATED_OPTIONS }),
    ]);

    const goal = await goalFixture({
      examBlueprintId: blueprint.id,
      kind: "exam",
      language: "pt",
      targetDate: new Date(now.getTime() + 90 * MS_PER_DAY),
      timezone: "UTC",
      userId: user.id,
    });

    await planFixture({
      goalId: goal.id,
      graph: {
        skills: [
          {
            area: MATH_SUBJECT,
            lessons: 2,
            name: skill.name,
            round: 0,
            skillId: skill.id,
            topics: ["Porcentagem"],
          },
        ],
      },
      settings: { pace: { factor: 1, source: "typical" } },
    });

    const getInputsKey = async () => {
      const context = await loadPlanContext({ goal, now });

      if (!context) {
        throw new Error("Expected the goal's plan");
      }

      const { inputsKey } = await computePath({ context, now });
      return inputsKey;
    };

    const before = await getInputsKey();

    await recordChoiceOptions({
      board: "Inep",
      edition: "2025",
      examBlueprintId: blueprint.id,
      now,
      options: 4,
      source: { title: "Prova 2025", url: "https://example.test/prova-2025.pdf" },
    });

    const stored = await prisma.examBlueprint.findUniqueOrThrow({ where: { id: blueprint.id } });

    expect(getExamFormats(examStructureSchema.parse(stored.structure))).toMatchObject([
      { kind: "multipleChoice", options: 4 },
    ]);

    await expect(getInputsKey()).resolves.toBe(before);
  });
});

function holdPlan(planId: string) {
  const held = Promise.withResolvers<number>();
  const released = Promise.withResolvers<null>();

  const done = prisma.$transaction(
    async (tx) => {
      await tx.$queryRaw`SELECT id FROM plans WHERE id = ${planId}::uuid FOR UPDATE`;
      const [backend] = await tx.$queryRaw<{ pid: number }[]>`SELECT pg_backend_pid() AS pid`;
      held.resolve(backend?.pid ?? 0);
      await released.promise;
    },
    { timeout: READER_TIMEOUT_MS },
  );

  done.catch((error: unknown) => held.reject(error));

  return { done, pid: held.promise, release: () => released.resolve(null) };
}

describe("a publisher that loses its claim while it waits for a plan", () => {
  it("marks nothing: the alphabet lesson's plan and its learner keep their versions", async () => {
    const { plan, root, write } = await alphabetCase();
    const holder = holdPlan(plan.id);
    const holderPid = await holder.pid;
    const writing = write();

    try {
      await waitForBlockedStatement(holderPid, /FOR UPDATE OF plan/u);

      await prisma.lesson.update({ data: { contentStatus: "failed" }, where: { id: root.id } });
    } finally {
      holder.release();
      await Promise.all([holder.done, writing]);
    }

    await expect(writing).resolves.toBe(false);

    await expect(prisma.plan.findUniqueOrThrow({ where: { id: plan.id } })).resolves.toMatchObject({
      inputVersion: plan.inputVersion,
    });
  });
});
