import { CourseLevel, type TransactionClient, sql } from "@zoonk/db";
import { normalizeString } from "@zoonk/utils/string";
import { z } from "zod";
import { conversationScenarioSchema } from "../../language/conversations/conversation-contract";
import { chaptersOwnedBy, lessonsOwnedBy } from "../../library/_utils/content-organization";
import { type FixScope, isPrivateTo } from "../_utils/fix-scope";
import { PRIVATE_CONTENT, toJson } from "../_utils/resolved-change";
import { changesField, sharedRowHandler } from "./shared-row";

const text = z.string().trim().min(1);

const skillFields = {
  description: text,
  example: text.nullable(),
  level: z.enum(CourseLevel).nullable(),
  name: text,
};

/** A company renames what only its own lessons teach: any other skill is shared with everyone's. */
async function skillProblem(
  db: TransactionClient,
  id: string,
  scope: FixScope,
): Promise<string | undefined> {
  if (scope.kind === "staff") {
    return undefined;
  }

  // Counted by whose they are, since Zoonk's own rows have no organization to compare.
  const { organizationId } = scope;

  const [lessons, ownLessons, chapters, ownChapters] = await Promise.all([
    db.lessonSkill.count({ where: { skillId: id } }),
    db.lessonSkill.count({
      where: { lesson: { ...lessonsOwnedBy(organizationId), ownerId: null }, skillId: id },
    }),
    db.chapterSkill.count({ where: { skillId: id } }),
    db.chapterSkill.count({
      where: { chapter: { ...chaptersOwnedBy(organizationId), ownerId: null }, skillId: id },
    }),
  ]);

  const isShared = lessons !== ownLessons || chapters !== ownChapters;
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
    const row = await db.skill.findUnique({ where: { id } });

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

    return tx.skill.update({
      data: { ...data, ...(data.name ? { normalizedName: normalizeString(data.name) } : {}) },
      where: { id },
    });
  },
});

export const scenarioSet = sharedRowHandler({
  fields: { content: conversationScenarioSchema },
  load: async (db, id) => {
    const row = await db.conversationScenario.findUnique({
      include: { chapter: { select: { ownerId: true, visibility: true } } },
      where: { id },
    });

    return (
      row && {
        problem:
          row.chapter.ownerId || row.chapter.visibility !== "public" ? PRIVATE_CONTENT : undefined,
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
    tx.conversationScenario.update({
      data: { content: conversationScenarioSchema.parse(values.content) },
      where: { id },
    }),
});

export const tutorAnswerSet = sharedRowHandler({
  audience: "everyone",
  fields: { answer: text },
  load: async (db, id, scope) => {
    const row = await db.tutorSharedAnswer.findUnique({
      include: {
        step: {
          select: {
            lesson: { select: { ownerId: true, visibility: true } },
            lessonId: true,
            retiredAt: true,
            staged: true,
          },
        },
      },
      where: { id },
    });

    return (
      row && {
        problem:
          (isPrivateTo(scope, row.step.lesson) ? PRIVATE_CONTENT : undefined) ||
          (row.step.retiredAt !== null || row.step.staged
            ? "Only current screens can be fixed."
            : undefined),
        row: { answer: row.answer },
        unit: { id: row.step.lessonId, kind: "lesson" },
      }
    );
  },
  model: "TutorSharedAnswer",
  rules:
    "What the buddy answers on a current screen of a published lesson when someone taps one of its suggestions. Saved learner questions keep their own answer.",
  table: sql`tutor_shared_answers`,
  write: (tx, id, values, { writer }) =>
    tx.tutorSharedAnswer.update({
      data: { answer: text.parse(values.answer), model: writer },
      where: { id },
    }),
});

export const mediaAltSet = sharedRowHandler({
  fields: { alt: text.nullable() },
  load: async (db, id) => {
    const row = await db.mediaAsset.findUnique({
      select: { alt: true, ownerId: true, visibility: true },
      where: { id },
    });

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
    tx.mediaAsset.update({ data: { alt: text.nullable().parse(values.alt) }, where: { id } }),
});
