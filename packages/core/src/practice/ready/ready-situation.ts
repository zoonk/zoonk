import { type PracticePage } from "@zoonk/ai/tasks/practice/practice-page";

export type ReadySituation = {
  channels: readonly ("chat" | "phone")[];
  /** Saved with the copy a company makes, so it isn't offered again. Never change one. */
  id: string;
  language: "en";
  /** Their first message already tells what happened, so a page that shows it leaves the story out. */
  openingTells?: boolean;
  page: PracticePage;
  /** Official guidance its words follow, where a wrong word would do harm. */
  sources?: readonly { readOn: string; url: string }[];
  team: "leads" | "sales" | "support";
};
