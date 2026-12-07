import { type LanguageConversationView } from "@zoonk/core/language/conversations/conversation-contract";

export type CallAbout = "call" | "speakingMock" | "task";

export function getCallAbout({
  examTask,
  kind,
}: Pick<LanguageConversationView, "kind"> & { examTask: object | null }): CallAbout {
  if (kind === "speakingMock") {
    return "speakingMock";
  }

  return examTask ? "task" : "call";
}
