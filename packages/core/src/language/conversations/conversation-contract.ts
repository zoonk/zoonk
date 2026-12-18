import { SPEAKING_MOCK_EXAMS } from "@zoonk/ai/tasks/language/exam-speaking-exams";
import { CEFR_LEVELS } from "@zoonk/utils/cefr";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { answerTimeZoneSchema } from "../../learner/contract";
import { activityBrainPowerSchema, missionMomentSchema } from "../../sessions/completion-contract";
import { progressCelebrationShape } from "../../sessions/progress-celebration";
import {
  examSpeakingFeedbackSchema,
  examSpeakingFeedbackViewSchema,
  examTaskSnapshotSchema,
  examTaskViewSchema,
} from "../exam-speaking/speaking-contract";
import { callEndingSchema } from "./_utils/call-ending";
import { isWebRtcAudioOffer } from "./_utils/webrtc-offer";
import { callFeedbackSchema, speakingMockFeedbackSchema } from "./call-feedback-contract";
import { conversationTurnsSchema } from "./conversation-turn-contract";
import { liveCallCueSchema, liveCallScriptSchema } from "./live-call-script-contract";
import { onboardingMissionsSchema } from "../../onboarding-missions/onboarding-missions-contract";

const MAX_SDP_LENGTH = 100_000;
const MAX_PRACTICE_MINUTES = 5;

const MAX_CALL_MINUTES = 20;

export const PRACTICE_CONVERSATION_MINUTES = [1, 2, 3, MAX_PRACTICE_MINUTES] as const;
const practiceMinutesSchema = z.union(
  PRACTICE_CONVERSATION_MINUTES.map((minutes) => z.literal(minutes)),
);

const MAX_SPOKEN_SECONDS = 1260;

export const speakingMockExamSchema = z.enum(SPEAKING_MOCK_EXAMS).meta({ id: "SpeakingMockExam" });

export type SpeakingMockExam = z.infer<typeof speakingMockExamSchema>;

export type ConversationTurn = z.infer<typeof conversationTurnsSchema>[number];

const hintPairs = z.array(z.object({ meaning: z.string(), phrase: z.string() }));

export const conversationScenarioSchema = z.object({
  character: z.object({ name: z.string(), place: z.string(), role: z.string() }),
  characterBrief: z.string(),
  hintPairs: z
    .unknown()
    .transform((pairs) => hintPairs.safeParse(pairs).data)
    .optional(),
  hints: z.array(z.string()),
  objectives: z.array(z.object({ description: z.string(), label: z.string() })),
  openingLine: z.string(),
  situation: z.string(),
  title: z.string(),
});

export type ConversationScenario = z.infer<typeof conversationScenarioSchema>;

export const speakingMockScenarioSchema = conversationScenarioSchema.extend({
  exam: speakingMockExamSchema,
});

export const examSpeakingScenarioSchema = conversationScenarioSchema.extend({
  examTask: examTaskSnapshotSchema,
});

export const conversationFeedbackSchema = z.discriminatedUnion("kind", [
  callFeedbackSchema,
  speakingMockFeedbackSchema,
  examSpeakingFeedbackSchema,
]);

export type ConversationFeedback = z.infer<typeof conversationFeedbackSchema>;

const conversationFeedbackViewSchema = z.discriminatedUnion("kind", [
  callFeedbackSchema,
  speakingMockFeedbackSchema,
  examSpeakingFeedbackViewSchema,
]);

export type ConversationFeedbackView = z.infer<typeof conversationFeedbackViewSchema>;
export type CallFeedback = z.infer<typeof callFeedbackSchema>;
export type SpeakingMockFeedback = z.infer<typeof speakingMockFeedbackSchema>;
export type SpeakingCriterion = SpeakingMockFeedback["criteria"][number]["criterion"];

export const languageConversationStartInputSchema = z
  .discriminatedUnion("kind", [
    z.strictObject({
      chapterId: uuidSchema().meta({ description: "The unit to practice" }),
      goalId: uuidSchema()
        .optional()
        .meta({ description: "The language goal; the active one when left out" }),
      kind: z.literal("practice"),
      minutes: practiceMinutesSchema.meta({ description: "How long the call lasts" }),
      previewId: uuidSchema().optional(),
    }),
    z.strictObject({
      goalId: uuidSchema(),
      kind: z.literal("personal"),
      minutes: practiceMinutesSchema,
      scenarioId: uuidSchema(),
    }),
    z.strictObject({
      blockId: uuidSchema().meta({ description: "Today's checkpoint block of a language goal" }),
      kind: z.literal("checkpoint"),
    }),
    z.strictObject({
      goalId: uuidSchema().meta({
        description:
          "An English goal preparing for IELTS or TOEFL iBT (a language goal, or the exam goal it moved to); the mock follows that exam",
      }),
      kind: z.literal("speakingMock"),
    }),
    z.strictObject({
      goalId: uuidSchema().meta({
        description:
          "A goal preparing for DELE, DELF or DALF, a Goethe-Zertifikat or Cambridge English, in that exam's language (`speaking` on the goal's exam or language view)",
      }),
      kind: z.literal("examSpeaking"),
      task: z
        .string()
        .min(1)
        .max(10)
        .meta({
          description: "The task's key in the exam's speaking paper (`speaking.tasks[].key`)",
        }),
    }),
  ])
  .meta({ id: "LanguageConversationStartInput" });

export type LanguageConversationStartInput = z.infer<typeof languageConversationStartInputSchema>;

export const languageConversationCompletionInputSchema = z
  .strictObject({
    connectionId: uuidSchema().meta({
      description:
        "The originating connection reservation; preserve it when completing this attempt",
    }),
    spokenSeconds: z.int().min(0).max(MAX_SPOKEN_SECONDS),
    timeZone: answerTimeZoneSchema,
    turns: conversationTurnsSchema,
    usedHelp: z.boolean().meta({ description: "The learner used Help" }),
  })
  .meta({ id: "LanguageConversationCompletionInput" });

export type LanguageConversationCompletionInput = z.infer<
  typeof languageConversationCompletionInputSchema
>;

const objectiveViewSchema = conversationScenarioSchema.shape.objectives.element.extend({
  met: z.boolean(),
});

export const checkpointChallengeSchema = z.enum(["boss", "finalBoss", "weekly"]);

export const languageConversationViewSchema = z
  .object({
    challenge: checkpointChallengeSchema
      .nullable()
      .meta({
        description:
          "What a `checkpoint` call is: a language unit's call (`weekly`, a name kept from older clients), or one an older plan ended its parts with (`boss`, `finalBoss`). Finishing it ends its stop. Null for other calls",
      }),
    character: z.object({ name: z.string(), place: z.string(), role: z.string() }),
    exam: speakingMockExamSchema
      .nullable()
      .meta({ description: "The exam a speaking mock follows; null for other calls" }),
    examTask: examTaskViewSchema
      .nullable()
      .meta({
        description: "The exam task an `examSpeaking` call practices; null for other calls",
      }),
    goalId: uuidSchema().nullable(),
    hintMeanings: z.array(z.string()).optional(),
    hints: z.array(z.string()),
    id: uuidSchema(),
    kind: z.enum(["practice", "checkpoint", "speakingMock", "examSpeaking"]),
    level: z.enum(CEFR_LEVELS),
    locked: z
      .boolean()
      .meta({
        description:
          "True when a call requires Plus and the learner lacks it. Checkpoints require Plus, including completed results. A language unit's call, an older plan's weekly call, a practice call longer than the free plan allows and certificate exam speaking calls require Plus until completed",
      }),
    minutes: z.int().min(1).max(MAX_CALL_MINUTES),
    objectives: z.array(objectiveViewSchema),
    openingLine: z.string(),
    planned: z
      .boolean()
      .optional()
      .meta({ description: "A practice call scheduled in a study block" }),
    result: z
      .object({
        brainPower: activityBrainPowerSchema,
        feedback: conversationFeedbackViewSchema.nullable(),
        passed: z.boolean(),
        spokenSeconds: z.int(),
        stars: z.int().min(0).max(3),
      })
      .nullable()
      .meta({
        description:
          "Null until the call ends. While `runningMockId` is set, `feedback` is null: a mock's tasks are graded once its sitting ends",
      }),
    runningMockId: uuidSchema()
      .nullable()
      .meta({
        description:
          "The mock sitting still running that this completed exam task is part of, by the id the mock's routes take (a plan's mock's block id, an anytime mock's own id); null once it ends, and for any other call",
      }),
    scenarioId: uuidSchema()
      .optional()
      .meta({ description: "The learner's private situation for this call" }),
    situation: z.string(),
    status: z.enum(["ready", "completed"]),
    targetLanguage: z.string(),
    title: z.string(),
    unit: z.object({ chapterId: uuidSchema(), title: z.string() }).nullable(),
    weeklyActivity: z.literal("conversation").optional(),
  })
  .meta({ id: "LanguageConversation" });

export type LanguageConversationView = z.infer<typeof languageConversationViewSchema>;

export const completedLanguageConversationSchema = languageConversationViewSchema
  .extend({
    ...progressCelebrationShape,
    ...callEndingSchema.shape,
    missionMoment: missionMomentSchema.nullable(),
    onboardingMissions: onboardingMissionsSchema.nullable(),
  })
  .meta({ id: "CompletedLanguageConversation" });

export type CompletedLanguageConversation = z.infer<typeof completedLanguageConversationSchema>;

export const languageConversationSetupSchema = z
  .object({
    connectionId: uuidSchema(),
    continuesCall: z
      .boolean()
      .meta({
        description:
          "True when this connection continues the call's talk window after a drop: the call so far still stands, and its turns go with the SDP offer. False when it opens a new call",
      }),
    deadlineAt: z.iso.datetime().meta({ description: "When the server hangs the call up" }),
    script: liveCallScriptSchema,
    seconds: z
      .int()
      .positive()
      .meta({
        description:
          "How long until the server hangs up, from when its answer arrived, whatever the device's clock says: the hard stop",
      }),
    sessionUrl: z.string(),
    talkSeconds: z
      .int()
      .positive()
      .meta({
        description:
          "The talk time left when the server answered: start ending the call this long after the answer arrived. `seconds` adds the wrap-up for the goodbye",
      }),
    voice: z.string(),
  })
  .meta({ id: "LanguageConversationSetup" });

export type LanguageConversationSetup = z.infer<typeof languageConversationSetupSchema>;

export const liveCallSdpInputSchema = z
  .strictObject({
    sdp: z
      .string()
      .min(1)
      .max(MAX_SDP_LENGTH)
      .refine(isWebRtcAudioOffer, { error: "Expected a WebRTC offer with an audio section" })
      .meta({ description: "The browser's WebRTC SDP offer, with an audio section" }),
    sessionConfig: z
      .object({
        providerOptions: z
          .object({
            zoonk: z
              .object({
                turns: conversationTurnsSchema
                  .optional()
                  .meta({
                    description:
                      "The call so far, when the connection continues it (`continuesCall`): the character carries on from it. Ignored otherwise",
                  }),
              })
              .optional(),
          })
          .optional(),
      })
      .optional()
      .meta({ description: "Everything else in it is ignored: the server owns the configuration" }),
  })
  .meta({ id: "LiveCallSdpInput" });
export type LiveCallSdpInput = z.infer<typeof liveCallSdpInputSchema>;
export const liveCallSdpResponseSchema = z
  .object({ sdp: z.string(), sessionId: z.string() })
  .meta({ id: "LiveCallSdpResponse" });

export const languageConversationObjectiveCheckInputSchema = z
  .strictObject({
    connectionId: uuidSchema().meta({
      description: "The live connection the learner is talking on",
    }),
    turns: conversationTurnsSchema,
  })
  .meta({ id: "LanguageConversationObjectiveCheckInput" });

export type LanguageConversationObjectiveCheckInput = z.infer<
  typeof languageConversationObjectiveCheckInputSchema
>;

export const languageConversationObjectiveCheckSchema = z
  .object({
    goodbye: z
      .boolean()
      .meta({
        description:
          "This check read the transcript sent and found it ending with the learner and the character saying goodbye to each other: end the call without a goodbye cue, unless the learner spoke or typed after sending it. False when it found none or read nothing new",
      }),
    objectivesMet: z
      .array(z.string())
      .meta({ description: "Labels of every objective the learner has achieved so far" }),
    progress: liveCallCueSchema
      .nullable()
      .meta({
        description:
          "Tell the character what the learner achieved, and once every objective is met to ask nothing new. Send it once the learner speaks or sends a typed reply, never into their silence, which the character would answer aloud, and drop it when the goodbye cue goes. Null when this check found nothing new or a goodbye",
      }),
  })
  .meta({ id: "LanguageConversationObjectiveCheck" });

export type LanguageConversationObjectiveCheck = z.infer<
  typeof languageConversationObjectiveCheckSchema
>;
