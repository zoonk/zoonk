import {
  type NewMedia,
  type ReviewItem,
  type ReviewPart,
  type ReviewedChange,
} from "@zoonk/core/brands/changes/get-brand-change-review";

type ListOf = Extract<ReviewItem, { kind: "list" }>["of"];
type PresenceChange = Extract<ReviewItem, { kind: "presence" }>["change"];
type ScreenChange = Extract<ReviewItem, { kind: "screen" }>["change"];

/** Every word a review shows, in the reader's language. The app that draws one passes them in. */
export type ReviewWords = {
  drawing: string;
  drawingFailed: string;
  ideas: string;
  lists: Record<ListOf, string>;
  /** Over a picture, recording or icon a change brings, before and once it's made. */
  newMedia: Record<"made" | "needed", Record<NewMedia["kind"], string>>;
  merges: { into: string; out: string };
  moved: string;
  newChapter: string;
  noLongerRight: string;
  nowRight: string;
  parts: Record<ReviewPart, string>;
  pictures: { added: string; removed: string };
  presence: Record<PresenceChange, string>;
  release: string;
  /** Beside a lesson the company changed itself. */
  replacesEdit: string;
  rewrites: string;
  right: string;
  /** How long a lesson is, beside its title. */
  screenCount: (count: number) => string;
  screens: Record<ScreenChange, string>;
  /** What a change is about when it has no title of its own. */
  units: Partial<Record<ReviewedChange["unit"], string>>;
  unseen: string;
  /** Names for stored values, such as a language's code. */
  values: Partial<Record<ReviewPart, Partial<Record<string, string>>>>;
  languages: Partial<Record<string, string>>;
  words: string;
};
