import { type LanguageConversationCompletionInput } from "@zoonk/core/language/conversations/conversation-contract";
import { type getSkillTest } from "@zoonk/core/skill-tests/sitting";
import { type SkillTestOptions } from "@zoonk/core/skill-tests/skill-test-contract";
import { type CallConnectionActions } from "../language/conversation/use-call-connection";
import { type StudyQuestionAnswer } from "../session/session-types";

/** One sitting as its learner reads it: the next thing to do, or the result. */
export type SkillTestView = Extract<
  Awaited<ReturnType<typeof getSkillTest>>,
  { status: "ready" }
>["sitting"];

export type SkillTestOption = SkillTestOptions["options"][number];

export type SkillTestTalk = Omit<LanguageConversationCompletionInput, "timeZone">;

export type SkillTestAnswer = { answer: StudyQuestionAnswer; durationMs: number; itemId: string };

/** Every action answers with the sitting after it, or null when it didn't go through. */
export type SkillTestActions = {
  answer: (answer: SkillTestAnswer) => Promise<SkillTestView | null>;
  call: CallConnectionActions;
  finish: () => Promise<SkillTestView | null>;
  read: () => Promise<SkillTestView | null>;
  /** Keeps a text that isn't done yet. False when it wasn't saved. */
  saveText: (text: string) => Promise<boolean>;
  sendTalk: (talk: SkillTestTalk) => Promise<SkillTestView | null>;
  sendText: (text: string) => Promise<SkillTestView | null>;
};

export type SkillTestPerson = { image: string | null; name: string };
