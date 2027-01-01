import {
  type Compare,
  type PictureArea,
  type ProductPlace,
} from "@zoonk/core/library/steps/contract/product-screen-schemas";
import { type ProductPictureFile } from "./product-drawing";

type Shown = { alt: string; frame?: PictureArea; picture: ProductPictureFile };

export type LessonScreen =
  | (Shown & { action?: string; kind: "picture"; ring?: PictureArea; text: string })
  | { compare: Compare; kind: "compare"; text: string }
  | { kind: "place"; place: ProductPlace; text: string }
  | { kind: "words"; text: string }
  | (Shown & {
      /** The first is right. */
      kind: "guess";
      options: readonly string[];
      question: string;
      reveal: string;
    });

export type CompanyLessonStory = { screens: LessonScreen[]; title: string };
