import { imageSceneSchema } from "@zoonk/ai/tasks/images/image-scene-schema";
import { type LessonDiagramParams } from "@zoonk/ai/tasks/images/lesson-diagram";
import scenes from "./scenes.json" with { type: "json" };

export type PaletteRole = "accent" | "lines" | "parts" | "surface";

export type LessonDiagramInput = Required<Pick<LessonDiagramParams, "alt" | "scene">> & {
  language: string;
  /**
   * The palette role the picture is mostly drawn in, for a lesson whose pictures show the same thing
   * on several screens and must keep its colors from one to the next.
   */
  mainColor?: "surface";
  /**
   * The palette roles the shapes must use, accent only when listed, and no color off the palette,
   * for a scene whose lesson draws the same things on other screens: a thing in another role, or
   * in a color off the palette, looks like a different thing from one screen to the next.
   */
  roles?: PaletteRole[];
  /** Lines the scene asks for as ordinary text, which a bold drawing contradicts. */
  regularTexts?: string[];
};

/** Library pictures an image model drew wrong, from the scenes planned for them. */
const PRODUCTION_CASES = scenes.map((entry) => ({
  id: `production-${entry.id}`,
  origin: "production" as const,
  userInput: {
    alt: entry.alt,
    language: entry.language,
    ...("mainColor" in entry && { mainColor: "surface" as const }),
    ...("regularTexts" in entry && { regularTexts: entry.regularTexts }),
    ...("roles" in entry && { roles: entry.roles as PaletteRole[] }),
    scene: imageSceneSchema.parse(entry.scene),
  } satisfies LessonDiagramInput,
}));

const WRITTEN_CASES: {
  alt: string;
  id: string;
  labels: [string, string][];
  language: string;
  objects: string;
}[] = [
  {
    alt: "東京、品川、横浜が一本の線で結ばれ、品川と横浜の間は東京と品川の間より長い。",
    id: "rail-line-ja",
    labels: [
      ["東京駅", "above the left dot"],
      ["品川駅", "above the middle dot"],
      ["横浜駅", "above the right dot"],
      ["7分", "below the first stretch"],
      ["18分", "below the second stretch"],
    ],
    language: "ja",
    objects:
      "one straight horizontal railway line with three station dots, the stretch from the first to the second dot 7 units long and from the second to the third 18 units long",
  },
  {
    alt: "4칸 중 3칸과 8칸 중 6칸이 색칠되어 같은 길이를 이루는 두 막대.",
    id: "equal-fractions-ko",
    labels: [
      ["3/4", "beside the upper bar"],
      ["6/8", "beside the lower bar"],
    ],
    language: "ko",
    objects:
      "two horizontal bars of the same size, one above the other: the upper one split into 4 equal parts with 3 filled, the lower one into 8 equal parts with 6 filled",
  },
  {
    alt: "Die Geschäftsführung steht über drei Abteilungen.",
    id: "long-words-org-chart-de",
    labels: [
      ["Geschäftsführung", "in the top box"],
      ["Einkaufsabteilung", "in the left box below"],
      ["Qualitätssicherung", "in the middle box below"],
      ["Kundenbetreuung", "in the right box below"],
    ],
    language: "de",
    objects: "an organization chart with one box on top linked by lines to three boxes below it",
  },
  {
    alt: "Horloge 1 : 3 h 00. Horloge 2 : 7 h 30.",
    id: "two-clocks-fr",
    labels: [
      ["1", "above the left clock"],
      ["2", "above the right clock"],
    ],
    language: "fr",
    objects:
      "two round clocks side by side, the left one showing 3:00 and the right one showing 7:30 with its hour hand halfway between 7 and 8",
  },
  {
    alt: "A web page where five lines, from Pet Care down to Care for pets while you are away., all look like the same large bold heading.",
    id: "page-lines-one-size-en",
    labels: [
      ["Pet Care", "first line of the page, as a large bold heading"],
      ["Dog Walking", "second line of the page, the same size"],
      ["Walks tailored to your dog.", "third line of the page, the same size"],
      ["Pet Sitting", "fourth line of the page, the same size"],
      ["Care for pets while you are away.", "fifth line of the page, the same size"],
    ],
    language: "en",
    objects:
      "a web page in a browser window with five lines of text stacked top to bottom, every line the same large bold size",
  },
  {
    alt: "Trois pizzas coupées en quatre ; une part de chacune est colorée, avec l'étiquette Pour une personne : 3/4 de pizza.",
    id: "caption-under-pizzas-fr",
    labels: [["Pour une personne : 3/4 de pizza", "below the three pizzas, as one caption"]],
    language: "fr",
    objects:
      "three identical pizzas seen from above, side by side, each cut into four equal slices with one slice colored bright orange",
  },
  {
    alt: "A knight on a 4 by 4 board with dots marking each square it can reach.",
    id: "knight-moves-en",
    labels: [],
    language: "en",
    objects:
      "a 4 by 4 chessboard corner with a knight on the bottom left square and one dot on each of the two squares it can jump to",
  },
];

export const TEST_CASES = [
  ...PRODUCTION_CASES,
  ...WRITTEN_CASES.map(({ alt, id, labels, language, objects }) => ({
    id,
    userInput: {
      alt,
      language,
      scene: {
        focalObject: objects,
        kind: "diagram" as const,
        labels: labels.map(([text, target]) => ({ target, text })),
        layout: "single" as const,
        motion: null,
        relation: null,
        supportingObjects: [],
      },
    } satisfies LessonDiagramInput,
  })),
];
