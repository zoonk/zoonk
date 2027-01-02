import { profileQuestionSchema } from "@zoonk/core/profile/questions/profile-question-contract";
import { AddressForm, LearnerConditionKind, NewsletterSource } from "@zoonk/db/enums";
import { z } from "zod";
import { learningProfileSchema } from "./learning-profile";
import { memoryExportSchema } from "./memory";

const rowsSchema = z.array(z.record(z.string(), z.unknown()));

export const accountDataExportSchema = z
  .object({
    account: z
      .object({
        createdAt: z.iso.datetime(),
        email: z.string(),
        image: z.string().nullable(),
        name: z.string(),
        username: z.string().nullable(),
      })
      .meta({ description: "The account's name, username, email and creation date" }),
    addressForm: z
      .enum(AddressForm)
      .nullable()
      .meta({ description: "How the learner asked to be addressed; null when not chosen" }),
    answers: z.object({ attempts: rowsSchema }).meta({ description: "Every answer" }),
    brands: rowsSchema.meta({
      description: "Companies the learner learns with or follows, and what they agreed to share",
    }),
    buddy: z
      .object({ conversations: rowsSchema, exampleLines: rowsSchema })
      .meta({
        description:
          "Conversations with the buddy (per lesson, chapter, goal or mock, with each question and answer) and the example lines lessons wrote from memory",
      }),
    companies: z
      .array(
        z.object({
          answers: rowsSchema,
          company: z.string().meta({ description: "The company's name" }),
          practices: rowsSchema,
          saved: rowsSchema,
          sent: rowsSchema,
        }),
      )
      .meta({
        description:
          "What's the learner's own at each company that trains them: their answers, the lessons they saved, their practices while the words are kept, and the notes and practices they sent somebody there",
      }),
    conditions: z
      .array(
        z.object({
          condition: z.enum(LearnerConditionKind).meta({ description: "Consented condition" }),
          createdAt: z.iso.datetime().meta({ description: "When the condition was saved" }),
          note: z.string().nullable().meta({ description: "The learner's own words for other" }),
        }),
      )
      .meta({ description: "Every consented condition, including its note" }),
    exportedAt: z.iso.datetime(),
    feedback: z
      .object({ messages: rowsSchema })
      .meta({ description: "Votes on content and messages sent to the team" }),
    goals: rowsSchema.meta({ description: "Goals with their plans, plan items and plan changes" }),
    language: z
      .object({
        calls: rowsSchema,
        disputedTakes: z
          .array(
            z.object({
              deletesAt: z.iso
                .datetime()
                .meta({ description: "When the take and any recording of it are deleted" }),
              disputedAt: z.iso.datetime(),
              language: z.string().meta({ description: "The language the sentence is in" }),
              recordingUrl: z
                .string()
                .nullable()
                .meta({
                  description:
                    "The kept recording, which opens with the learner's own session; null when it wasn't sent",
                }),
              sentence: z.string().meta({ description: "The sentence the learner said" }),
            }),
          )
          .meta({ description: "Spoken takes the learner said were heard wrong" }),
        levels: rowsSchema,
        mistakePatterns: rowsSchema,
        pronunciationReviews: rowsSchema,
        readingScripts: rowsSchema,
        words: rowsSchema,
      })
      .meta({
        description:
          "Language levels, words, pronunciation reviews, calls, mistake patterns, disputed spoken takes and the scripts chosen for languages read in two",
      }),
    learnerModel: z
      .object({
        certificates: rowsSchema,
        milestones: rowsSchema,
        mistakes: rowsSchema,
        skills: rowsSchema,
      })
      .meta({ description: "Skill states, the mistakes notebook, milestones and certificates" }),
    memory: memoryExportSchema,
    newsletter: z
      .object({
        locale: z.string().meta({ description: "The app language the newsletter is written in" }),
        source: z.enum(NewsletterSource).meta({ description: "Where the address was first given" }),
        subscribedAt: z.iso.datetime(),
        unsubscribedAt: z.iso
          .datetime()
          .nullable()
          .meta({
            description: "When it was turned off; kept so a typed signup can't turn it back on",
          }),
      })
      .nullable()
      .meta({
        description: "The account address's newsletter subscription; null when it never had one",
      }),
    page: z
      .object({
        blocked: rowsSchema,
        interests: rowsSchema,
        links: rowsSchema,
        pastUsernames: rowsSchema,
        projects: rowsSchema,
        reports: rowsSchema,
        roles: rowsSchema,
        skills: rowsSchema,
        top: z.record(z.string(), z.unknown()).nullable(),
      })
      .meta({
        description:
          "Their own page as they wrote it, shown or not, the usernames they had, and the people they blocked or reported",
      }),
    profile: learningProfileSchema,
    profileAnswers: z
      .array(
        z.object({
          answeredAt: z.iso
            .datetime()
            .meta({ description: "When this answer or consent was saved" }),
          outcome: z
            .enum(["answered", "declined"])
            .meta({ description: "Saved answer or explicit decline" }),
          question: profileQuestionSchema,
          version: z.int().meta({ description: "Question version answered" }),
        }),
      )
      .meta({ description: "Every profile question status record" }),
    progress: z
      .object({
        daily: rowsSchema,
        learningEvents: rowsSchema,
        totals: z.record(z.string(), z.unknown()).nullable(),
      })
      .meta({ description: "Brain Power and Energy totals, daily totals and the learning ledger" }),
    sayings: rowsSchema.meta({
      description: "The learner's own sentences about how they learn, removed ones included",
    }),
    start: z
      .object({ drafts: rowsSchema, instrumentWaitlist: rowsSchema, sources: rowsSchema })
      .meta({ description: "Goals typed before a plan, added sources and instrument waitlists" }),
    study: z
      .object({ examResults: rowsSchema, mockExams: rowsSchema, sessions: rowsSchema })
      .meta({ description: "Study sessions with their blocks, mock exams and exam results" }),
    usage: rowsSchema.meta({ description: "Use of daily and monthly allowances" }),
  })
  .meta({
    description: "Everything Zoonk keeps about the learner, as one download",
    id: "AccountDataExport",
  });
