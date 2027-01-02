import { type PracticePage } from "@zoonk/ai/tasks/practice/practice-page";

export type ReadySituation = {
  channels: readonly ("chat" | "phone")[];
  /** Saved with the copy a company makes, so it isn't offered again. Never change one. */
  id: string;
  language: "en";
  openingTells?: boolean;
  page: PracticePage;
  /** Its name among `LIBRARY_PICTURES`. */
  picture: string;
  /** Official guidance its words follow, where a wrong word would do harm. */
  sources?: readonly { readOn: string; url: string }[];
  team: "leads" | "sales" | "support";
};
