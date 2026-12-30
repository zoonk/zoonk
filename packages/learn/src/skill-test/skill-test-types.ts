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

export type SkillTestAnswer = { answer: StudyQuestionAnswer; durationMs: number; itemId: string };

/** `isSaved` is false for what the server wouldn't take, such as what reached it too late. */
export type SkillTestSaved = { isSaved: boolean; view: SkillTestView };

export type SentPart = "answer" | "text";

/** Every action answers with the sitting after it, or null when it didn't go through. */
export type SkillTestActions = {
  answer: (answer: SkillTestAnswer) => Promise<SkillTestSaved | null>;
  call: CallConnectionActions;
  finish: () => Promise<SkillTestView | null>;
  read: () => Promise<SkillTestView | null>;
  /** Goes on with a test whose clock was stopped. */
  resume: () => Promise<SkillTestView | null>;
  /** Keeps a text that isn't done yet. False when it wasn't saved. */
  saveText: (text: string) => Promise<boolean>;
  /** Hands in the call, which our server heard for itself. */
  sendTalk: () => Promise<SkillTestView | null>;
  sendText: (text: string) => Promise<SkillTestSaved | null>;
};

export type SkillTestPerson = { image: string | null; name: string };
