import {
  type NewMedia,
  type ReviewItem,
  type ReviewPart,
  type ReviewedChange,
} from "@zoonk/core/brands/changes/get-brand-change-review";

type ListOf = Extract<ReviewItem, { kind: "list" }>["of"];
type PresenceChange = Extract<ReviewItem, { kind: "presence" }>["change"];
type ScreenChange = Extract<ReviewItem, { kind: "screen" }>["change"];

type LookFacts = Record<"button" | "page" | "text" | "titleFace" | "wordFace", string>;

type PickWords = { added: string; is: string; removed: string };

/** Every word a review shows, in the reader's language. The app that draws one passes them in. */
export type ReviewWords = {
  /** Beside an answer that counts as right: one that did already, does now, or no longer does. */
  answers: PickWords;
  drawing: string;
  drawingFailed: string;
  /** When what our AI explained for answers people typed is deleted, unread. */
  forgotten: string;
  ideas: string;
  lists: Record<ListOf, string>;
  /** A look is drawn, so most of these are for a screen reader. */
  look: {
    after: string;
    /** The sample's button. */
    action: string;
    /** Over how it was, for a change nobody has to decide on anymore. */
    before: string;
    dark: string;
    faces: Record<"mono" | "sans" | "serif", string>;
    now: string;
    /** What a page that has none wears. */
    ours: string;
    said: (facts: LookFacts) => string;
    title: string;
  };
  /** Over a picture, recording or icon a change brings, before and once it's made. */
  newMedia: Record<"made" | "needed", Record<NewMedia["kind"], string>>;
  merges: { into: string; out: string };
  /** The same, beside the step a learner has to find because it's wrong. */
  mistakes: PickWords;
  moved: string;
  newChapter: string;
  /** In place of a drawing, for a lesson whose card shows its own first picture. */
  ownPicture: string;
  parts: Record<ReviewPart | "cover", string>;
  pictures: { added: string; removed: string };
  presence: Record<PresenceChange, string>;
  release: string;
  /** Beside a lesson the company changed itself. */
  replacesEdit: string;
  rewrites: string;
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
