import { type OpeningSection } from "@zoonk/db/enums";
import {
  type Compare,
  type PictureArea,
  type ProductAction,
  type ProductPlace,
} from "../../../library/steps/contract/product-screen-schemas";
import { type ChartVisual } from "../../../library/steps/contract/step-contract";
import { type LessonCover } from "../../lessons/company-course";
import { type CompanyFont } from "../../look/draw-look";
import { type CompanyLook } from "../../look/look-contract";
import { type ReviewPicture } from "./review-names";
import { type ReviewLine } from "./screen-lines";

export const FIELD_PARTS = [
  "alt",
  "applicantsKnow",
  "applyUrl",
  "audience",
  "brandTopic",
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
  "needs",
  "origin",
  "original",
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

export type ScreenPicture = ReviewPicture & { frame: PictureArea | null; ring: PictureArea | null };

export type ScreenFigure = {
  chart: ChartVisual | null;
  compare: Compare | null;
  place: ProductPlace | null;
};

/** `icon` is null for the lesson's own first picture. */
type ReviewCover = { icon: string | null; name: string };

/** What a sample of the company's page writes: its own line, and its first lesson. */
export type LookSampleWords = {
  lesson: { cover: LessonCover; title: string } | null;
  title: string;
};

/** What one lesson's screens say, with its map of ideas. */
export type LessonItem = Extract<ReviewItem, { kind: "lesson" | "screen" }>;

export type ReviewItem =
  | { after: string | null; before: string | null; kind: "field"; part: ReviewPart | null }
  /** What stands beside a lesson's title on the page. */
  | { after: ReviewCover; before: ReviewCover | null; kind: "cover" }
  /** What the page wears, all of it at once. `fonts` are the ones either side names. */
  | {
      after: CompanyLook | null;
      before: CompanyLook | null;
      fonts: CompanyFont[];
      kind: "look";
      sample: LookSampleWords;
    }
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
        | "topics";
    }
  | {
      button: { after: ProductAction | null; before: ProductAction | null };
      change: "added" | "changed" | "removed";
      /** What it has beside its own words, when that changes. */
      facts: {
        after: string | null;
        before: string | null;
        part: "alt" | "drawing" | "highlight" | "source";
      }[];
      figure: { after: ScreenFigure | null; before: ScreenFigure | null };
      /** Something changes that no line or picture shows, such as how an activity works. */
      hasUnseen: boolean;
      isPage: boolean;
      isProduct: boolean;
      kind: "screen";
      lines: ReviewLine[];
      optionPictures: {
        after: ReviewPicture | null;
        before: ReviewPicture | null;
        index: number;
      }[];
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
