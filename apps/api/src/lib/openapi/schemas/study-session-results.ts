import { unshownCertificatesSchema } from "@zoonk/core/certificates/certificate-contract";
import { reminderOfferSchema } from "@zoonk/core/reminders/study-reminder-contract";
import { milestoneSchema } from "@zoonk/core/sessions/completion-contract";
import { missionSchema } from "@zoonk/core/sessions/mission-contract";
import { MasteryState, StudySessionStatus } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { extraTimeSchema, logicalDateSchema, studyWeekDaySchema } from "./study-sessions";

const idSchema = uuidSchema();
const masteryStateSchema = z.enum(MasteryState);

const beltSchema = z.object({
  bpPerLevel: z.number().int(),
  bpToNextLevel: z.number().int(),
  color: z.string(),
  isMaxLevel: z.boolean(),
  level: z.number().int(),
  progressInLevel: z.number().int(),
});

export const studySessionSummaryResponseSchema = z
  .object({
    accuracy: z.number().min(0).max(1).nullable(),
    belt: z
      .object({
        after: beltSchema,
        before: beltSchema,
        colorChanged: z.boolean(),
        stripesGained: z.number().int(),
      })
      .nullable(),
    bestStreak: z
      .number()
      .int()
      .min(0)
      .meta({ description: "The most right answers in a row on new or due material" }),
    brainPower: z.number().int().min(0),
    buddyAte: z.object({
      fixes: z.number().int().min(0),
      newIdeas: z.number().int().min(0),
      reviews: z.number().int().min(0),
    }),
    capsulesSealed: z.array(
      z.object({
        lessonId: idSchema,
        opensOn: logicalDateSchema.nullable(),
        title: z.string().nullable(),
      }),
    ),
    ceremony: milestoneSchema.nullable().meta({ description: "At most one ceremony per session" }),
    certificates: unshownCertificatesSchema,
    comesBack: z.array(z.object({ date: logicalDateSchema, skills: z.number().int().min(0) })),
    correct: z.number().int().min(0),
    energy: z.object({ after: z.number(), before: z.number() }).nullable(),
    extraTime: extraTimeSchema,
    finished: z
      .boolean()
      .meta({
        description:
          'The session has finished at least once, or no block can be played next: every block is done or skipped, or the only work left is a mock exam still being prepared. Remains true while extra blocks wait. False after "Stop for today" if the session has never finished and playable blocks remain',
      }),
    fullMeal: z.boolean(),
    minutes: z.number().int().min(0),
    missions: z.array(missionSchema),
    mistakesSaved: z.number().int().min(0),
    netScore: z
      .number()
      .int()
      .nullable()
      .meta({
        description:
          "Right minus wrong on the session's net-scored questions (Cebraspe practice and swipe capsules); null without them",
      }),
    newCards: z.array(z.object({ description: z.string(), name: z.string(), skillId: idSchema })),
    preparation: z.object({ after: z.number().nullable(), before: z.number().nullable() }),
    progress: z
      .object({ after: z.number().nullable(), before: z.number().nullable() })
      .meta({
        description:
          "A goal that isn't an exam reads its progress here, not `preparation`: the share of its plan's lessons studied or known, as the syllabus's `lessons` say. Null for an exam, and `before` for a session started before it was kept",
      }),
    questions: z.number().int().min(0),
    reminderOffer: reminderOfferSchema,
    sessionId: idSchema,
    skillsMoved: z.array(
      z.object({
        from: masteryStateSchema,
        name: z.string(),
        skillId: idSchema,
        to: masteryStateSchema,
      }),
    ),
    status: z.enum(StudySessionStatus),
    tomorrow: z.object({ title: z.string() }).nullable(),
    topHyperdrive: z.number().int().min(0),
    week: z.object({ days: z.array(studyWeekDaySchema) }).optional(),
  })
  .meta({ id: "StudySessionSummary" });
