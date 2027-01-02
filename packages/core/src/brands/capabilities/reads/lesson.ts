import "server-only";
import { db } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { readSavedLessonMap } from "../../../library/lessons/lesson-map";
import { CURRENT_STEPS } from "../../../library/lessons/lesson-versions";
import { contentSeenBy } from "../../_utils/team-only";
import { readDrawnDetail } from "../../courses/_utils/drawn-detail";
import { findLessonEmbed } from "../../lessons/embed/find-lesson-embed";
import { NOT_FOUND } from "../_utils/not-found";
import { defineCapability } from "../define-capability";
import { drawnTextSchema, toDrawnText } from "./drawn-text";
import {
  SCREEN_PARTS_INCLUDE,
  lessonPracticeFields,
  readLessonPractice,
  screenPartsFields,
  toScreenParts,
} from "./lesson-parts";

export const getLesson = defineCapability({
  command: "lesson",
  description:
    "Everything in one lesson, as it is now: its screens, what's behind them, and the questions asked later. Each has the id a change names. Read it before proposing a change, since a change sends whole fields.",
  effect: "read",
  input: z.strictObject({ lessonId: uuidSchema() }),
  name: "get_lesson",
  open: true,
  output: z.object({
    canDo: z.string().nullable(),
    description: z.string(),
    embed: z
      .object({
        html: z.string().meta({ description: "An iframe to paste into any page's HTML, as it is" }),
        src: z
          .string()
          .meta({
            description: "Its address alone, for a site builder that takes only an address",
          }),
      })
      .nullable()
      .meta({
        description:
          "Plays the lesson inside the company's own website, such as its help. The person who plays it isn't known there, so the team's own plays count in get_numbers. null while the lesson isn't public",
      }),
    id: uuidSchema(),
    ideas: z
      .array(
        z.object({
          about: z
            .string()
            .nullable()
            .meta({ description: "What people read about it before they start" }),
          label: z.string().nullable(),
          text: z.string(),
        }),
      )
      .meta({ description: "What it teaches, in the order screens name them" }),
    language: z.string(),
    screens: z.array(
      z.object({
        content: z.json().meta({ description: "Its fields, by the kind of screen" }),
        ...screenPartsFields,
        id: uuidSchema().meta({ description: "The Step id" }),
        kind: z.string(),
        pictureId: uuidSchema().nullable(),
        questionId: uuidSchema()
          .nullable()
          .meta({ description: "The practice question (Item) id" }),
      }),
    ),
    ...lessonPracticeFields,
    drawn: drawnTextSchema.nullable(),
    title: z.string(),
    version: z
      .int()
      .meta({ description: "What Lesson.setScreens takes as version. 0: nobody wrote it yet" }),
    written: z.boolean(),
  }),
  path: "/lessons/{lessonId}",
  products: ["brands", "teams"],
  role: "member",
  run: async (actor, { lessonId }) => {
    const lesson = await db.query.lessons.findFirst({
      where: {
        id: lessonId,
        organizationId: actor.organizationId,
        ownerId: { isNull: true },
        ...contentSeenBy(actor),
      },
      with: {
        steps: { ...SCREEN_PARTS_INCLUDE, orderBy: { position: "asc" }, where: CURRENT_STEPS },
      },
    });

    if (!lesson) {
      return NOT_FOUND;
    }

    const [practice, drawn, embed] = await Promise.all([
      readLessonPractice(actor, lessonId),
      readDrawnDetail(lesson.steps),
      findLessonEmbed({ lessonId, organizationId: actor.organizationId }),
    ]);

    return {
      data: {
        ...practice,
        canDo: lesson.canDo,
        description: lesson.description,
        drawn: toDrawnText(drawn),
        embed,
        id: lesson.id,
        ideas: (readSavedLessonMap(lesson.summary)?.ideas ?? []).map(({ about, label, text }) => ({
          about: about ?? null,
          label: label ?? null,
          text,
        })),
        language: lesson.language,
        screens: lesson.steps.map((step) => ({
          ...toScreenParts(step),
          content: z.json().parse(step.content),
          id: step.id,
          kind: step.kind,
          pictureId: step.mediaAssetId,
          questionId: step.itemId,
        })),
        title: lesson.title,
        version: lesson.steps[0]?.version ?? 0,
        written: lesson.contentStatus === "completed",
      },
      status: "ok",
    };
  },
  summary: "One lesson's screens",
  title: "Lesson",
});
