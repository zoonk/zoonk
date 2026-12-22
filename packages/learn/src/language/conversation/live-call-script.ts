import { type LanguageConversationSetup } from "@zoonk/core/language/conversations/conversation-contract";

export type LiveCallScript = LanguageConversationSetup["script"];

/** The setup's typed-reply cue ends where the reply goes, quoted so it reads as data. */
export function toTypedReplyCue(script: LiveCallScript, reply: string): string {
  return `${script.cues.typedReply}${JSON.stringify(reply)}`;
}
