import { formatLessonDocuments } from "../_utils/lesson-documents";

/** What questions about a law or a guideline are written from. */
export type ItemOfficialText = {
  /** Excerpts of the current text of the laws and guidelines the skills rest on, tagged page by page. */
  sources?: string | null;
  /** Names of the laws the skills rest on whose text couldn't be read. */
  unreadLaws?: readonly string[];
};

export function formatOfficialText({ sources, unreadLaws = [] }: ItemOfficialText): string {
  const unread = unreadLaws.length > 0 ? `\n    UNREAD_LAWS: ${unreadLaws.join(" | ")}\n` : "";
  return `${unread}${formatLessonDocuments({ sources: sources ?? undefined })}`;
}
