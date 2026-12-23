import { type LanguageConversationIntro } from "@zoonk/core/language/conversations/checkpoint-call-contract";

/** An examiner isn’t someone the learner calls, so exams keep "Start call". */
export function callsCharacter(conversation: Pick<LanguageConversationIntro, "examTask" | "kind">) {
  return !conversation.examTask && conversation.kind !== "speakingMock";
}
