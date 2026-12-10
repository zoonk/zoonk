import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { checkpointChallengeSchema, languageConversationViewSchema } from "./conversation-contract";

export type CheckpointChallenge = z.infer<typeof checkpointChallengeSchema>;

/** A checkpoint's call as its intro shows it before the call exists. */
const languageConversationIntroSchema = languageConversationViewSchema
  .pick({
    challenge: true,
    character: true,
    exam: true,
    examTask: true,
    kind: true,
    level: true,
    minutes: true,
    objectives: true,
    situation: true,
    targetLanguage: true,
    title: true,
    weeklyActivity: true,
  })
  .meta({ id: "LanguageConversationIntro" });

export type LanguageConversationIntro = z.infer<typeof languageConversationIntroSchema>;

/**
 * Where a language goal's checkpoint stands as its screen opens, read without writing anything:
 * the call already made, its intro, the unit's call not written yet, earlier work first, Plus
 * required, or not a language call at all.
 */
export const languageCheckpointCallSchema = z
  .discriminatedUnion("status", [
    z
      .object({ conversationId: uuidSchema(), status: z.literal("ready") })
      .meta({
        description:
          "The call exists, finished or not: open it (`GET /v1/language-conversations/{conversationId}`)",
        id: "LanguageCheckpointCallReady",
      }),
    z
      .object({ intro: languageConversationIntroSchema, status: z.literal("notStarted") })
      .meta({
        description:
          'The call isn\'t made yet; `POST /v1/language-conversations` with `kind: "checkpoint"` makes it',
        id: "LanguageCheckpointCallIntro",
      }),
    z
      .object({
        challenge: checkpointChallengeSchema.meta({
          description:
            "The plan challenge the call is: a phase's (`boss`), the last phase's (`finalBoss`) or a language unit's call (`weekly`, a name kept from an older plan's weekly call)",
        }),
        status: z.literal("preparing"),
        unitTitle: z.string(),
        weeklyActivity: z.literal("conversation").optional(),
      })
      .meta({
        description:
          "The unit's call isn't written yet: Start writes and makes it (`POST /v1/language-conversations`)",
        id: "LanguageCheckpointCallPreparing",
      }),
    z
      .object({ reason: z.enum(["challenge", "lessons"]), status: z.literal("earlierFirst") })
      .meta({
        description:
          "Earlier lessons of the session come first (`lessons`), so the call can't start yet. `challenge` is retained for older clients and is never returned",
        id: "LanguageCheckpointCallEarlierFirst",
      }),
    z
      .object({ status: z.literal("plusRequired") })
      .meta({
        description:
          "The learner's plan leaves phase challenges to Plus, so the call can't start; the challenge's intro is `GET /v1/challenges/{planItemId}`",
        id: "LanguageCheckpointCallPlusRequired",
      }),
    z
      .object({ status: z.literal("notLanguage") })
      .meta({
        description:
          "Not a language goal's call (another goal's checkpoint, or the Trickster's short fight): the block plays as a checkpoint (`GET /v1/checkpoints/{blockId}`)",
        id: "LanguageCheckpointCallNotLanguage",
      }),
  ])
  .meta({ id: "LanguageCheckpointCall" });

export type LanguageCheckpointCall = z.infer<typeof languageCheckpointCallSchema>;
