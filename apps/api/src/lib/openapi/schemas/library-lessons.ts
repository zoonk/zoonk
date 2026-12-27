import { readerScriptFields } from "@zoonk/core/language/reading-script/reading-script-contract";
import { libraryLessonRunSchema } from "@zoonk/core/lesson-player/contract";
import { type TeachingStepKind } from "@zoonk/core/lesson-player/playable-lesson";
import { lessonTutorSuggestionSchema } from "@zoonk/core/lesson-questions/contract";
import { appliedFigureSchema } from "@zoonk/core/lesson-questions/teaching-change-contract";
import { activityExpectedSchema } from "@zoonk/core/library/activities/activity-expected-answer";
import { toleranceSchema } from "@zoonk/core/library/activities/activity-schemas";
import { lessonMapSchema } from "@zoonk/core/library/lessons/lesson-map";
import { stepMarksSchema } from "@zoonk/core/library/marks/step-marks-contract";
import { stepContentSchemas } from "@zoonk/core/library/steps/contract/step-contract";
import { EXERCISE_KINDS } from "@zoonk/core/player/contracts/exercise-content";
import { type LessonFit } from "@zoonk/core/view-models/onboarding/get-lesson-fit";
import { CourseLevel } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { activityDetails } from "./activity-details";
import { checkContentViewSchema } from "./check-content";
import { serializedStepSchema } from "./language-exercise";

const stepBaseShape = {
  id: uuidSchema(),
  position: z.int().min(0),
  skillId: uuidSchema()
    .nullable()
    .meta({ description: "The skill the screen teaches or checks, when it has its own" }),
};

const stepImageObjectSchema = z.object({
  alt: z.string(),
  height: z.int().nullable(),
  id: uuidSchema().meta({ description: "The image's media asset, to vote on the image itself" }),
  url: z.string(),
  width: z.int().nullable(),
});

const stepImageSchema = stepImageObjectSchema
  .nullable()
  .meta({ description: "The screen's image and its text alternative" });

const stepCitationSchema = z
  .discriminatedUnion("kind", [
    z.object({
      kind: z.literal("material"),
      page: z.int().min(1).nullable().meta({ description: "Null for material without pages" }),
      title: z.string(),
      unit: z.enum(["page", "section", "slide"]),
    }),
    z.object({
      checkedAt: z.iso
        .datetime()
        .meta({ description: "When the document was last fetched and found current" }),
      kind: z.literal("source"),
      publisher: z.string().nullable(),
      title: z.string(),
      url: z.string().nullable().meta({ description: "The official text, when it's online" }),
    }),
    z.object({ kind: z.literal("notInMaterial") }),
  ])
  .nullable()
  .meta({
    description:
      "Where the screen comes from. `material`: the page or slide of the learner's own material, for lessons built from it. `source`: a public document its facts come from (a law, an exam notice), with when it was last checked (`checkedAt`). `notInMaterial`: an explanation in a lesson built from the learner's material that no page of it supports",
    id: "LessonStepCitation",
  });

const screenPictureSchema = z
  .object({
    alt: z
      .string()
      .meta({
        description:
          "What the picture shows, with every detail its question needs, so the question can be answered without it",
      }),
    required: z
      .boolean()
      .meta({
        description:
          "The question is about the picture's numbered parts, so it can't be answered without it: while `imagePending`, take no answer until the picture comes, and leave the screen out if its wait ends without it. Any other picture is optional: let the learner answer from `alt`",
      }),
  })
  .nullable()
  .meta({
    description:
      "The screen's own picture, drawn or not (`image` once it's drawn). Null when the screen has none; option pictures are in `content`",
    id: "ScreenPicture",
  });

const clipUrlSchema = z.string().nullable();

const voiceSchema = z
  .object({
    audioUrl: clipUrlSchema.meta({ description: "What the voice says as the screen opens" }),
    options: z
      .record(
        z.string(),
        z.object({
          audioUrl: clipUrlSchema.meta({ description: "The option's name, for when it's touched" }),
          reasonAudioUrl: clipUrlSchema.meta({ description: "Its `reason`, for after the check" }),
        }),
      )
      .optional()
      .meta({ description: "A question's options, by option id" }),
  })
  .optional()
  .meta({
    description:
      "Set when `content.heard` is: a lesson for children who don't read yet, whose text, options and reasons are said by these clips. Null for a line that has no clip yet",
  });

function teachingStepSchema<TKind extends TeachingStepKind>(kind: TKind) {
  return z.object({
    ...stepBaseShape,
    citation: stepCitationSchema,
    content: stepContentSchemas[kind],
    image: stepImageSchema,
    imagePending: z
      .boolean()
      .meta({
        description:
          "The screen asks for a picture that is still being drawn (the lesson was written moments ago): read the lesson again in a few seconds for `image`",
      }),
    kind: z.literal(kind),
    marks: stepMarksSchema,
    optionPictures: z
      .record(z.string(), stepImageObjectSchema)
      .optional()
      .meta({
        description:
          "A question whose options are pictures: each drawn picture by option id. An option without one (still being drawn, or taken out of use) shows its `picture.alt`",
      }),
    picture: screenPictureSchema,
    ...((kind === "check" || kind === "explanation") && { voice: voiceSchema }),
    pictureWaitStartedAt: z
      .number()
      .int()
      .optional()
      .meta({
        description:
          "Original screen-generation time in epoch milliseconds. Missing pictures may arrive for five minutes from this time; reopening does not restart the wait",
      }),
  });
}

const languageStepSchema = z
  .object({
    ...stepBaseShape,
    exercise: serializedStepSchema,
    kind: z.enum(EXERCISE_KINDS),
    wordHints: z
      .object({ note: z.string().nullable(), pronunciationTip: z.string().nullable() })
      .nullable()
      .meta({ description: "The word's usage note and pronunciation tip, when it has either" }),
  })
  .meta({ description: "A language exercise screen: `exercise` holds what it shows and checks" });

const activityStepSchema = teachingStepSchema("activity").extend({
  ...activityDetails,
  minTolerance: toleranceSchema
    .nullable()
    .meta({
      description:
        "How far a `numeric` answer may always be from the right one on this template, when the check's own tolerance is tighter (a guess on a slider can't land closer than its steps): right within either. Null when the template has none",
    }),
  offersSolution: z
    .boolean()
    .meta({ description: "Whether the learner can reveal a worked solution after the last hint" }),
  roundedAnswer: z
    .object({
      places: z
        .int()
        .nonnegative()
        .nullable()
        .meta({
          description:
            "The decimal places the answer is rounded to, the coarsest rounding the check accepts. Null when the answer is a whole number, so it needs no rounding",
        }),
      value: z.number().meta({ description: "The answer rounded to `places`" }),
    })
    .nullable()
    .meta({
      description:
        "A `numeric` check's answer rounded as far as the check still accepts it. Its `places` are the precision of the answer's text in a check result: `correctAnswer`, and the learner's `answerText` when rounding it to them keeps its grade; otherwise `answerText` has the fewest digits that keep its grade. A check result's `expected` stays exact. Null on other checks",
      id: "ActivityRoundedAnswer",
    }),
});

// A ref to the named union needs an allOf wrapper to be optional, which strict clients can't decode; its options stay refs.
const explanationStepSchema = teachingStepSchema("explanation").extend({
  ...activityDetails,
  exploreExpected: z.discriminatedUnion("kind", activityExpectedSchema.options).optional(),
});

const spokenAnswerStepSchema = teachingStepSchema("spokenAnswer").extend({
  listening: serializedStepSchema
    .nullable()
    .meta({
      description:
        '"I can\'t talk now": the same sentence as a listening exercise to play instead; answer it with a `listening` answer. Null without a sentence behind the screen',
    }),
});

export const playableStepSchema = z
  .union([
    activityStepSchema,
    teachingStepSchema("check").extend({ content: checkContentViewSchema }),
    explanationStepSchema,
    teachingStepSchema("hook"),
    spokenAnswerStepSchema,
    teachingStepSchema("summary"),
    teachingStepSchema("typedAnswer"),
    teachingStepSchema("workedExample"),
    languageStepSchema,
  ])
  .meta({ id: "PlayableLibraryStep" });

const lessonChapterSchema = z.object({ id: uuidSchema(), title: z.string() }).nullable();

const lessonSkillSchema = z.object({ id: uuidSchema(), name: z.string() });

const lessonOutlineShape = {
  description: z.string(),
  id: uuidSchema(),
  language: z.string(),
  title: z.string(),
};

export const playableLessonSchema = z.object({
  ...lessonOutlineShape,
  appliedFigures: z.array(appliedFigureSchema).optional(),
  canDo: z.string().nullable().meta({ description: "What the learner will be able to do" }),
  chapter: lessonChapterSchema,
  deferredPractice: z
    .object({ runId: z.string(), stepId: z.string() })
    .optional()
    .describe("A practice left open on a completed lesson. Its run accepts only that practice."),
  level: z.enum(CourseLevel),
  pendingChangeId: uuidSchema().optional(),
  skills: z.array(lessonSkillSchema),
  steps: z.array(playableStepSchema),
  summary: lessonMapSchema
    .nullable()
    .meta({
      description:
        "The lesson map, which comes after the last screen (except after testing out) and stays in the lesson's menu once the lesson ends. Null for a lesson that ends on its own summary screen and before its map is written",
    }),
  targetLanguage: z.string().nullable(),
});

export const tutorSuggestionsSchema = z
  .array(lessonTutorSuggestionSchema)
  .meta({
    description:
      "The tutor's suggestions for the lesson's screens, worded in the lesson's language: `label` is the suggestion's words, and `id` is what `POST /v1/lessons/{lessonId}/questions` takes as `suggestion` when the learner picks it. The question is stored in these same words",
  });

export const playableLibraryLessonResponseSchema = z
  .discriminatedUnion("status", [
    z.object({
      goalConnection: z
        .string()
        .nullable()
        .meta({
          description:
            "What this lesson settles in the question the signed-up learner's active goal asks, when that goal asks one narrow question; null otherwise",
        }),
      guestRuns: z
        .array(z.object({ guestId: uuidSchema(), runId: uuidSchema() }))
        .optional()
        .describe(
          "Unfinished sittings of this lesson transferred to the learner at sign-up, with the guest ID that holds their pending answers on this device.",
        ),
      lesson: playableLessonSchema.extend(readerScriptFields),
      place: libraryLessonRunSchema.shape.place,
      resume: libraryLessonRunSchema.shape.answers
        .optional()
        .describe("Saved answers from unfinished sittings, oldest first."),
      saved: z.boolean().optional().describe("Whether the learner has bookmarked the lesson."),
      status: z.literal("ready"),
      tutorSuggestions: tutorSuggestionsSchema,
    }),
    z.object({ lesson: z.object(lessonOutlineShape), status: z.literal("notGenerated") }),
    z
      .object({ lesson: z.object(lessonOutlineShape), status: z.literal("sessionRequired") })
      .meta({
        description:
          "A written lesson read without a session: only its public outline. Start a guest session (POST /guests) or sign in, then read it again for its screens",
      }),
  ])
  .meta({ id: "PlayableLibraryLessonResponse" });

export const libraryLessonProgressSchema = z
  .object({
    started: z
      .boolean()
      .meta({
        description:
          "The learner left a sitting of the lesson unfinished this week with an answer, so starting it again picks up where they left off",
      }),
  })
  .meta({ id: "LibraryLessonProgress" });

export const lessonFitSchema = z
  .object({
    chapter: z.object({
      id: uuidSchema(),
      lessonCount: z.int().min(0),
      lessonNumber: z
        .int()
        .min(0)
        .meta({ description: "The lesson's place in its chapter, from 1" }),
      title: z.string(),
    }),
    course: z
      .object({
        id: uuidSchema(),
        startChapterId: uuidSchema()
          .nullable()
          .meta({
            description:
              "Where \"Build my plan\" starts the course: this lesson's chapter, or null for the course's beginning (POST /courses/{courseId}/goals with it)",
          }),
        title: z.string(),
      })
      .nullable()
      .meta({ description: "The public course the chapter is part of; null outside one" }),
  })
  .meta({
    description:
      'Where a public lesson fits, for the end of a guest\'s lesson: its chapter and place in it, and the course "Build my plan" starts',
    id: "LessonFit",
  }) satisfies z.ZodType<LessonFit>;
