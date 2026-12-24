import { type Thing } from "@/components/give/giving";

/** What a small company's owner sends to the group chat. */
export type Sending = {
  lessons: { count: number; minutes: number; path: string } | null;
  practice: { id: string; title: string } | null;
  title: string;
  what: Extract<Thing, { kind: "situation" | "training" }>;
};
