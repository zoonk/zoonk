import { type OpeningSection } from "@zoonk/db/enums";
import { type PictureArea } from "../../../library/steps/contract/product-screen-schemas";
import { type ReviewPicture } from "./review-names";
import { type ReviewLine } from "./screen-lines";

export const FIELD_PARTS = [
  "alt",
  "applicantsKnow",
  "applyUrl",
  "audience",
  "brandTopic",
  "button",
  "canDo",
  "chapter",
  "closesOn",
  "color",
  "course",
  "customersKnow",
  "description",
  "employment",
  "example",
  "explorer",
  "highlight",
  "kind",
  "language",
  "lesson",
  "line",
  "name",
  "origin",
  "pay",
  "payCurrency",
  "payMax",
  "payMin",
  "payPeriod",
  "place",
  "postedOn",
  "problem",
  "product",
  "question",
  "source",
  "status",
  "suggestion",
  "team",
  "title",
  "topic",
  "website",
  "workMode",
] as const;

/** What a changed text is, for a screen to name in the reader's language. */
export type ReviewPart = (typeof FIELD_PARTS)[number] | "drawing";

/** A screen's picture as it's shown: the part of it, and what someone presses there. */
export type ScreenPicture = ReviewPicture & { frame: PictureArea | null; ring: PictureArea | null };

/** What one lesson's screens say, with its map of ideas. */
export type LessonItem = Extract<ReviewItem, { kind: "lesson" | "screen" }>;

export type ReviewItem =
  | { after: string | null; before: string | null; kind: "field"; part: ReviewPart | null }
  | {
      after: string[];
      before: string[];
      kind: "list";
      of:
        | OpeningSection
        | "chapters"
        | "courses"
        | "languages"
        | "lessons"
        | "links"
        | "products"
        | "topics"
        | "uses";
    }
  | {
      change: "added" | "changed" | "removed";
      /** What it has beside its own words, when that changes. */
      facts: {
        after: string | null;
        before: string | null;
        part: "alt" | "button" | "drawing" | "highlight" | "source";
      }[];
      /** Something changes that no line or picture shows, such as how an activity works. */
      hasUnseen: boolean;
      kind: "screen";
      lines: ReviewLine[];
      /** What each option of a guess shows, by the option's words. */
      optionPictures: { option: string; picture: ReviewPicture }[];
      picture: { after: ScreenPicture | null; before: ScreenPicture | null };
      /** From 1, in the lesson as it will be, or as it was for a removed one. */
      position: number;
      /** Where it was, when it moves among the screens that stay. */
      was: number | null;
    }
  /** The lesson's map of ideas, or the words and sentences it teaches. */
  | { hasUnseen: boolean; kind: "lesson"; lines: ReviewLine[]; of: "answers" | "ideas" | "words" }
  /** Two problems said in other words and counted as one; `into` is null when they part again. */
  | { into: string | null; kind: "merge"; was: string | null }
  | {
      change: "archived" | "created" | "hidden" | "removed" | "restored" | "shown";
      kind: "presence";
    }
  /** What our AI explained for answers people typed goes, and nobody at the company reads their words. */
  | { kind: "forgotten" }
  /** The picture beside a product's name, by its address. */
  | { after: string | null; before: string | null; kind: "picture" }
  /** Something changes that no other line shows, so nobody approves it without knowing. */
  | { kind: "unseen" }
  /** The course starts teaching a release, with the chapter it adds about what's new. */
  | { chapter: { title: string; topics: string[] } | null; kind: "release"; name: string }
  /** The whole lesson is written again; `why` is what changes for it. */
  | { editedByCompany: boolean; kind: "rewrite"; why: string | null }
  | {
      description: string | null;
      kind: "outline";
      lessons: {
        canDo: string | null;
        description: string;
        /** Empty when our AI writes it later, once the first person reaches it. */
        items: LessonItem[];
        /** How many screens `items` shows. */
        screens: number;
        title: string;
      }[];
      title: string | null;
    };
