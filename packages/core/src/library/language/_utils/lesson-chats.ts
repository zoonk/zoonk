import { type LanguageLessonContent } from "@zoonk/ai/tasks/language/language-lesson";

/** A lesson's chats, in the order the learner meets them. */
export const CHAT_NAMES = ["answer", "conversation", "secondConversation"] as const;

export type ChatName = (typeof CHAT_NAMES)[number];

export function listChatTurns(content: Partial<Pick<LanguageLessonContent, ChatName>>) {
  return CHAT_NAMES.flatMap((name) => content[name]?.turns ?? []);
}
