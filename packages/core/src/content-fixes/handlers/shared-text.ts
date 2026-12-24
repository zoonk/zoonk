import { CourseLevel, type TransactionClient, found, related, sql } from "@zoonk/db";
import { normalizeString } from "@zoonk/utils/string";
import { z } from "zod";
import { conversationScenarioSchema } from "../../language/conversations/conversation-contract";
import { type FixScope, isPrivateTo } from "../_utils/fix-scope";
import { PRIVATE_CONTENT, toJson } from "../_utils/resolved-change";
import { isSkillShared } from "../_utils/shared-skill";
import { changesField, sharedRowHandler } from "./shared-row";

const text = z.string().trim().min(1);

const skillFields = {
  description: text,
  example: text.nullable(),
  level: z.enum(CourseLevel).nullable(),
  name: text,
};

/** A company renames what only its own lessons teach. */
async function skillProblem(
  db: TransactionClient,
  id: string,
  scope: FixScope,
): Promise<string | undefined> {
  const isShared =
    scope.kind === "company" &&
    (await isSkillShared(db, { organizationId: scope.organizationId, skillId: id }));

  return isShared ? "Other people's lessons teach this too, so its name stays." : undefined;
}

export const skillSet = sharedRowHandler({
  audience: "everyone",
  company: {
    rules:
      "What a lesson teaches, as review and progress name it: get_lesson lists it under topics. Only one that no lesson outside the company teaches. level stays.",
  },
  fields: skillFields,
  load: async (db, id, scope) => {
    const row = await db.orm.public.Skill.where({ id }).first();

    return (
      row && {
        problem:
          (isPrivateTo(scope, row) ? PRIVATE_CONTENT : undefined) ||
          (row.mergedIntoId ? `Use surviving Skill ${row.mergedIntoId}.` : undefined) ||
          (await skillProblem(db, id, scope)),
        roots: { skillIds: [id] },
        row: {
          description: row.description,
          example: row.example,
          level: row.level,
          name: row.name,
        },
        unit: { id, kind: "skill" },
      }
    );
  },
  model: "Skill",
  rules:
    "What a lesson teaches, as review and progress name it. Public unmerged skills with no owner. Identity stays; plans refresh on their next write. A new level is the band the skill is taught in from then on; its chapters in other bands keep it until a Chapter and Lesson setSkills fix takes it off them.",
  table: sql`skills`,
  validate: (row, next, { scope }) =>
    scope.kind === "company" && changesField({ next, row }, "level")
      ? "level stays: it decides who gets the lesson."
      : null,
  write: (tx, id, values) => {
    const data = z.object(skillFields).partial().parse(values);

    return found(
      tx.orm.public.Skill.where({ id }).updateAll({
        ...data,
        ...(data.name ? { normalizedName: normalizeString(data.name) } : {}),
      }),
    );
  },
});

export const scenarioSet = sharedRowHandler({
  fields: { content: conversationScenarioSchema },
  load: async (db, id) => {
    const row = await db.orm.public.ConversationScenario.where({ id })
      .include("chapter", (chapter) => chapter.select("ownerId", "visibility"))
      .first();

    return (
      row && {
        problem:
          related(row.chapter).ownerId || related(row.chapter).visibility !== "public"
            ? PRIVATE_CONTENT
            : undefined,
        row: { content: toJson(row.content) },
        unit: { id: row.chapterId, kind: "chapter" },
      }
    );
  },
  model: "ConversationScenario",
  rules:
    "Public chapters with no owner. Existing conversations keep their scenario snapshot; future conversations read the fix.",
  table: sql`conversation_scenarios`,
  write: (tx, id, values) =>
    found(
      tx.orm.public.ConversationScenario.where({ id }).updateAll({
        content: toJson(conversationScenarioSchema.parse(values.content)),
      }),
    ),
});

export const tutorAnswerSet = sharedRowHandler({
  audience: "everyone",
  fields: { answer: text },
  load: async (db, id, scope) => {
    const row = await db.orm.public.TutorSharedAnswer.where({ id })
      .include("step", (stepRow) =>
        stepRow
          .select("lessonId", "retiredAt", "staged")
          .include("lesson", (lesson) => lesson.select("ownerId", "visibility")),
      )
      .first();

    if (!row) {
      return null;
    }

    const step = related(row.step);

    return {
      problem:
        (isPrivateTo(scope, related(step.lesson)) ? PRIVATE_CONTENT : undefined) ||
        (step.retiredAt !== null || step.staged ? "Only current screens can be fixed." : undefined),
      row: { answer: row.answer },
      unit: { id: step.lessonId, kind: "lesson" },
    };
  },
  model: "TutorSharedAnswer",
  rules:
    "What the buddy answers on a current screen of a published lesson when someone taps one of its suggestions. Saved learner questions keep their own answer.",
  table: sql`tutor_shared_answers`,
  write: (tx, id, values, { writer }) =>
    found(
      tx.orm.public.TutorSharedAnswer.where({ id }).updateAll({
        answer: text.parse(values.answer),
        model: writer,
      }),
    ),
});

export const mediaAltSet = sharedRowHandler({
  fields: { alt: text.nullable() },
  load: async (db, id) => {
    const row = await db.orm.public.MediaAsset.where({ id })
      .select("alt", "ownerId", "visibility")
      .first();

    return (
      row && {
        problem: row.ownerId || row.visibility !== "public" ? PRIVATE_CONTENT : undefined,
        row: { alt: row.alt },
        unit: { id, kind: "mediaAsset" },
      }
    );
  },
  model: "MediaAsset",
  rules:
    "Public assets with no owner. Corrects the stored picture-check alt text. Learner-facing alt text lives in screen and item content and is fixed there; pixels stay.",
  table: sql`media_assets`,
  write: (tx, id, values) =>
    found(
      tx.orm.public.MediaAsset.where({ id }).updateAll({ alt: text.nullable().parse(values.alt) }),
    ),
});
