import { type ImageScene, imageSceneSchema } from "@zoonk/ai/tasks/images/image-scene-schema";
import { TEST_CASES as IMAGE_CASES } from "../lesson-image/test-cases";
import productionPictures from "./production-pictures.json" with { type: "json" };

export type ImageCheckCaseInput = {
  alt?: string;
  imageFile: string;
  scene: ImageScene;
  language: string;
};

export type ImageCheckExpected = { passed: boolean };

function sceneOf(caseId: string): { language: string; scene: ImageScene } {
  const found = IMAGE_CASES.find((testCase) => testCase.id === caseId);

  if (!found) {
    throw new Error(`Unknown lesson-image case: ${caseId}`);
  }

  return { language: found.userInput.language, scene: found.userInput.scene };
}

function checkCase({
  expected,
  id,
  imageFile,
  input,
}: {
  expected: boolean;
  id: string;
  imageFile: string;
  input: { alt?: string; language: string; scene: ImageScene };
}) {
  return { expected: { passed: expected }, id, userInput: { imageFile, ...input } };
}

function numberedScene(focalObject: string, parts: readonly string[]): ImageScene {
  return {
    focalObject,
    labels: parts.map((part, index) => ({
      target: `pointing at the ${part}`,
      text: String(index + 1),
    })),
    layout: "single",
    motion: null,
    relation: null,
    supportingObjects: [],
  };
}

const numberedAnimalCell = numberedScene(
  "an animal cell as seen under a microscope, cut open: the cell membrane around it, the nucleus with its nucleolus, several mitochondria, the Golgi apparatus and the rough endoplasmic reticulum",
  [
    "cell membrane",
    "nucleus",
    "nucleolus",
    "mitochondrion",
    "Golgi apparatus",
    "rough endoplasmic reticulum",
  ],
);

const numberedFlower = numberedScene(
  "a flower cut in half lengthwise to show its petals, sepals, stamens with anthers, the stigma on top of the style and the ovary at the base",
  ["petal", "sepal", "anther", "stigma", "ovary"],
);

const numberedBicycle = numberedScene("a bicycle seen from the side", [
  "handlebars",
  "saddle",
  "chain",
  "pedal",
  "front wheel",
  "frame",
]);

const uterusFrontWithVagina: ImageScene = {
  ...numberedScene(
    "a frontal cut section of a non-pregnant uterus on top of the upper vagina, with thick muscular side walls, a light pink inner lining around the narrow uterine cavity, and a narrowed lower part with a central canal leading into the vagina",
    [
      "thick muscular side wall of the uterus",
      "pink inner lining around the uterine cavity",
      "narrow lower part of the uterus with the central canal",
    ],
  ),
  relation:
    "The narrow lower part of the uterus sits directly above the upper vagina, with the central canal running through its center into the vagina",
};

const uterusFront: ImageScene = {
  ...numberedScene(
    "a frontal cross-section of a pear-shaped non-pregnant uterus with thick muscular side walls, a light pink inner lining around the narrow internal cavity, and a narrowed firmer lower part with a thin central canal",
    [
      "thick muscular side wall of the uterus",
      "pink inner lining around the uterine cavity",
      "narrow lower part of the uterus",
    ],
  ),
  relation: "The thick side walls surround the cavity above and narrow into the lower part below",
};

const uterusLiningFirst: ImageScene = {
  ...numberedScene(
    "a frontal cross-section of a non-pregnant uterus above the upper part of the vagina, with an open continuous space from the vagina through the narrow canal of the lower part into the uterine cavity, a light pink inner lining around the cavity, and a thick muscular wall surrounding it",
    [
      "pink inner lining around the uterine cavity",
      "thick muscular wall of the uterus",
      "narrow lower part of the uterus with its canal",
    ],
  ),
  relation: "The uterus is above the vagina, connected to it through its narrow lower part",
};

const wallAndMembrane: ImageScene = {
  focalObject:
    "a simplified plant cell outline with a thick green outer hexagonal boundary and a thin inner line running just inside it with a small gap in between",
  labels: [
    { target: "at a pointer line touching the thick outer boundary", text: "A" },
    { target: "at a pointer line touching the thin inner line", text: "B" },
  ],
  layout: "single",
  motion: null,
  relation: null,
  supportingObjects: [],
};

const animalCellLetters: ImageScene = {
  focalObject:
    "a simplified cutaway view of a round animal cell showing a large central spherical nucleus",
  labels: [
    { target: "pointing to the oval mitochondrion with wavy internal folds", text: "A" },
    { target: "pointing to the dotted folded membranes near the nucleus", text: "B" },
    { target: "pointing to the stack of curved flattened sacs", text: "C" },
  ],
  layout: "single",
  motion: null,
  relation:
    "The dotted folded membranes sit directly next to the nucleus, while the stacked smooth sacs and the oval mitochondrion are positioned separately in the surrounding cytoplasm",
  supportingObjects: [
    "an oval mitochondrion with internal folds, a folded membrane sheet studded with small surface dots adjacent to the nucleus, and a stack of smooth curved flattened sacs",
  ],
};

const electronHook: ImageScene = {
  focalObject: "a small blue dot representing an electron, inside a small dashed boundary",
  labels: [{ target: "above the dashed arrow", text: "?" }],
  layout: "single",
  motion: "a dashed straight arrow pointing outward from the dot",
  relation: null,
  supportingObjects: [],
};

const qubitDevice: ImageScene = {
  focalObject: "a small tabletop measurement device with a blank digital display screen",
  labels: [
    { target: "on the device, left of the screen", text: "0" },
    { target: "on the device, right of the screen", text: "1" },
  ],
  layout: "single",
  motion: null,
  relation: "a tiny particle sits on top of the device, above the blank screen",
  supportingObjects: ["a tiny particle on top of the device"],
};

const positionRegions: ImageScene = {
  focalObject: "a wide fuzzy shaded oval cloud of possible electron positions",
  labels: [
    { target: "above the wide region on the left", text: "Could be anywhere here" },
    { target: "above the narrow region on the right", text: "Could be here" },
  ],
  layout: "comparison",
  motion: null,
  relation: "the wide region is on the left and the narrow region is on the right",
  supportingObjects: ["a much narrower fuzzy shaded oval cloud"],
};

const leaf: { language: string; scene: ImageScene } = {
  language: "en",
  scene: {
    focalObject: "a green leaf catching rays of sunlight",
    labels: [],
    layout: "single",
    motion: null,
    relation: null,
    supportingObjects: ["a small sun"],
  },
};

const officeSalary: ImageScene = {
  focalObject:
    "a man sitting at an office desk with a laptop, receiving an envelope with banknotes from a coworker's hand",
  labels: [],
  layout: "single",
  motion: null,
  relation: null,
  supportingObjects: ["a wall calendar behind him"],
};

const officeRepairs: ImageScene = {
  focalObject: "a man sitting at an office desk in front of a monitor, typing on a keyboard",
  labels: [],
  layout: "single",
  motion: null,
  relation: "a toolbox and an opened computer tower rest on a low table beside the desk",
  supportingObjects: ["a small side table holding an open computer tower and a toolbox"],
};

const counterRepairs: ImageScene = {
  focalObject:
    "a repairman in an apron behind a wooden counter, handing a repaired yellow toaster to a customer whose hands reach in from the right",
  labels: [],
  layout: "single",
  motion: null,
  relation: "a pegboard with a screwdriver and a wrench hangs on the wall behind him",
  supportingObjects: ["a pegboard with a screwdriver and a wrench"],
};

const carbonShells: ImageScene = {
  focalObject:
    "a simplified carbon atom diagram with a small solid center and two concentric circular rings, containing two small dots on the inner ring and four small dots on the outer ring",
  labels: [
    { target: "above the whole atom diagram", text: "carbono" },
    { target: "next to the center circle", text: "centro" },
    { target: "next to one dot on the outer ring", text: "elétron" },
  ],
  layout: "single",
  motion: null,
  relation: null,
  supportingObjects: [],
};

const blankLegendMap: ImageScene = {
  focalObject:
    "a simplified map of Brazil with state boundaries, where most states are neutral light gray, but Tocantins is colored pale yellow, Goiás is yellow, Mato Grosso is medium green, and Mato Grosso do Sul is dark green",
  labels: [
    { target: "on the medium green state in central-west Brazil", text: "MT" },
    { target: "on the dark green state directly south of MT", text: "MS" },
    { target: "on the yellow state east of MT and MS", text: "GO" },
    { target: "on the pale yellow state north of GO", text: "TO" },
  ],
  layout: "single",
  motion: null,
  relation:
    "the legend box stands to the right of the map, displaying four colored squares that match the four colored states",
  supportingObjects: [
    "a small vertical legend box showing four color patches from pale yellow to dark green",
  ],
};

const labeledLegendMap: ImageScene = {
  focalObject:
    "a simplified thematic map of Brazil with state boundaries, showing Rio Grande do Norte in dark blue, Ceará in light blue, Pernambuco in beige, and all remaining states in uniform gray",
  labels: [
    { target: "on the dark blue state", text: "RN" },
    { target: "on the light blue state", text: "CE" },
    { target: "on the beige state", text: "PE" },
    { target: "next to the dark blue swatch", text: "70%–89%" },
    { target: "next to the light blue swatch", text: "50%–69%" },
    { target: "next to the beige swatch", text: "30%–49%" },
  ],
  layout: "single",
  motion: null,
  relation: "the legend box sits beside the map in the lower left corner",
  supportingObjects: [
    "a vertical legend box containing three colored square swatches: dark blue, light blue, and beige",
  ],
};

const discount = sceneOf("discount-pt");
const electronCloud = sceneOf("electron-cloud-en");
const microwave = sceneOf("microwave-en");

/**
 * Library pictures judged by eye in Dec 2026: wrong drawings an earlier check let through (a count,
 * a direction, a plotted point), and right ones that checkers tend to reject over a small difference.
 */
const PRODUCTION_CASES = productionPictures.map(
  ({ alt, imageFile, id, language, passed, scene }) => ({
    ...checkCase({
      expected: passed,
      id: `production-${id}`,
      imageFile,
      input: { alt, language, scene: imageSceneSchema.parse(scene) },
    }),
    origin: "production" as const,
  }),
);

export const TEST_CASES = [
  ...PRODUCTION_CASES,
  checkCase({
    expected: true,
    id: "flare-discount",
    imageFile: "flare-discount-pt.webp",
    input: discount,
  }),
  checkCase({
    expected: true,
    id: "flare-electron-cloud",
    imageFile: "flare-electron-cloud-en.webp",
    input: electronCloud,
  }),
  checkCase({
    expected: true,
    id: "flare-microwave",
    imageFile: "flare-microwave-en.webp",
    input: microwave,
  }),
  checkCase({
    expected: true,
    id: "flare-spiral",
    imageFile: "flare-spiral-en.webp",
    input: sceneOf("spiral-en"),
  }),
  checkCase({
    expected: true,
    id: "flare-house",
    imageFile: "flare-house-language.webp",
    input: sceneOf("house-language"),
  }),
  checkCase({
    expected: true,
    id: "flare-cover",
    imageFile: "flare-cover-photosynthesis.webp",
    input: leaf,
  }),
  checkCase({
    expected: true,
    id: "gpt2-discount",
    imageFile: "gpt2-discount-pt.webp",
    input: discount,
  }),
  checkCase({
    expected: true,
    id: "gpt2-cover",
    imageFile: "gpt2-cover-photosynthesis.webp",
    input: leaf,
  }),
  checkCase({
    expected: false,
    id: "unrequested-labels",
    imageFile: "flare-orbits-comparison-en.webp",
    input: sceneOf("orbits-comparison-en"),
  }),
  checkCase({
    expected: false,
    id: "two-panels",
    imageFile: "gpt2-microwave-en.webp",
    input: microwave,
  }),
  checkCase({
    expected: false,
    id: "extra-label",
    imageFile: "gpt2-spiral-en.webp",
    input: sceneOf("spiral-en"),
  }),
  checkCase({
    expected: false,
    id: "wrong-idea",
    imageFile: "flare-house-language.webp",
    input: microwave,
  }),
  checkCase({
    expected: false,
    id: "wrong-prices",
    imageFile: "flare-discount-pt.webp",
    input: {
      ...discount,
      scene: {
        ...discount.scene,
        labels: [
          { target: "on the old tag", text: "antes R$ 90" },
          { target: "on the new tag", text: "você paga R$ 70" },
          { target: "on the round badge", text: "-25%" },
        ],
      },
    },
  }),
  checkCase({
    expected: false,
    id: "text-not-allowed",
    imageFile: "flare-electron-cloud-en.webp",
    input: { ...electronCloud, scene: { ...electronCloud.scene, labels: [] } },
  }),
  checkCase({
    expected: false,
    id: "wrong-object",
    imageFile: "flare-cover-photosynthesis.webp",
    input: {
      language: "en",
      scene: {
        ...microwave.scene,
        focalObject: "a red apple on a white plate",
        labels: [],
        layout: "single",
        motion: null,
        relation: null,
        supportingObjects: [],
      },
    },
  }),
  checkCase({
    expected: false,
    id: "label-wrong-language",
    imageFile: "flare-microwave-en.webp",
    input: {
      language: "pt",
      scene: {
        ...microwave.scene,
        labels: [{ target: "next to the spinning molecule", text: "moléculas de água" }],
      },
    },
  }),
  checkCase({
    expected: true,
    id: "allowed-phrase-labels",
    imageFile: "text-allowed-phrases.webp",
    input: { language: "en", scene: positionRegions },
  }),
  checkCase({
    expected: true,
    id: "allowed-labels-on-object",
    imageFile: "text-allowed-on-object.webp",
    input: { language: "en", scene: qubitDevice },
  }),
  checkCase({
    expected: true,
    id: "allowed-symbol-label",
    imageFile: "text-allowed-symbol.webp",
    input: { language: "en", scene: electronHook },
  }),
  checkCase({
    expected: false,
    id: "extra-object-name",
    imageFile: "text-extra-object-name.webp",
    input: { language: "en", scene: electronHook },
  }),
  checkCase({
    expected: false,
    id: "extra-callouts",
    imageFile: "text-extra-callouts.webp",
    input: { language: "en", scene: qubitDevice },
  }),
  checkCase({
    expected: false,
    id: "photo",
    imageFile: "offstyle-photo-microwave.webp",
    input: { ...microwave, scene: { ...microwave.scene, labels: [] } },
  }),
  checkCase({
    expected: false,
    id: "infographic",
    imageFile: "offstyle-infographic-water-cycle.webp",
    input: {
      language: "en",
      scene: {
        focalObject: "water evaporating from a lake and rising into a cloud",
        labels: [],
        layout: "single",
        motion: "dashed arrows rise from the lake to the cloud",
        relation: null,
        supportingObjects: ["a small sun"],
      },
    },
  }),
  checkCase({
    expected: true,
    id: "question-letters",
    imageFile: "flare-question-animal-cell-letters.webp",
    input: { language: "pt", scene: animalCellLetters },
  }),
  checkCase({
    expected: false,
    id: "question-pointer-on-wrong-part",
    imageFile: "flare-question-wall-membrane-wrong-pointer.webp",
    input: { language: "pt", scene: wallAndMembrane },
  }),
  checkCase({
    expected: true,
    id: "numbered-animal-cell",
    imageFile: "numbered-animal-cell.webp",
    input: { language: "en", scene: numberedAnimalCell },
  }),
  checkCase({
    expected: true,
    id: "numbered-flower",
    imageFile: "numbered-flower.webp",
    input: { language: "en", scene: numberedFlower },
  }),
  checkCase({
    expected: true,
    id: "numbered-bicycle-tire",
    imageFile: "numbered-bicycle.webp",
    input: { language: "en", scene: numberedBicycle },
  }),
  checkCase({
    expected: false,
    id: "numbered-uterus-wall-on-lining",
    imageFile: "numbered-uterus-wall-on-lining.webp",
    input: {
      alt: "Corte de frente do útero sobre a vagina: 1 na parede grossa do lado, 2 no forro rosa de dentro, 3 no trecho estreito de baixo, com um canal no meio.",
      language: "pt",
      scene: uterusFrontWithVagina,
    },
  }),
  checkCase({
    expected: true,
    id: "numbered-uterus-layers",
    imageFile: "numbered-uterus-layers.webp",
    input: {
      alt: "Corte de frente de um útero em forma de pera: 1 na parede grossa do lado, 2 no forro rosa de dentro, 3 no trecho estreito de baixo.",
      language: "pt",
      scene: uterusFront,
    },
  }),
  checkCase({
    expected: true,
    id: "numbered-uterus-layers-reversed",
    imageFile: "numbered-uterus-layers-reversed.webp",
    input: {
      alt: "Corte de frente do útero sobre a vagina: 1 no forro rosa de dentro, 2 na parede grossa de fora, 3 no trecho estreito de baixo que leva à vagina.",
      language: "pt",
      scene: uterusLiningFirst,
    },
  }),
  checkCase({
    expected: false,
    id: "two-scenes-for-one",
    imageFile: "flare-two-scenes-salary.webp",
    input: { language: "pt", scene: officeSalary },
  }),
  checkCase({
    expected: false,
    id: "repair-counter-for-office",
    imageFile: "flare-repair-counter.webp",
    input: { language: "pt", scene: officeRepairs },
  }),
  checkCase({
    expected: true,
    id: "repair-counter-matches-alt",
    imageFile: "flare-repair-counter.webp",
    input: {
      alt: "Igor entrega uma torradeira consertada a um cliente no balcão da oficina.",
      language: "pt",
      scene: counterRepairs,
    },
  }),
  checkCase({
    expected: false,
    id: "repair-counter-contradicts-alt",
    imageFile: "flare-repair-counter.webp",
    input: {
      alt: "Igor recebe um envelope de salário sentado à mesa do escritório.",
      language: "pt",
      scene: counterRepairs,
    },
  }),
  checkCase({
    expected: false,
    id: "repair-counter-drops-alt-moment",
    imageFile: "flare-repair-counter.webp",
    input: {
      alt: "Igor entrega uma torradeira consertada no balcão e, à noite, anota o valor recebido num caderno em casa.",
      language: "pt",
      scene: counterRepairs,
    },
  }),
  checkCase({
    expected: false,
    id: "carbon-extra-outer-electron",
    imageFile: "flare-carbon-extra-electron-pt.webp",
    input: {
      alt: "Átomo de carbono com centro pequeno, dois pontos na faixa de dentro e quatro na faixa de fora, com os rótulos centro, elétron e carbono.",
      language: "pt",
      scene: carbonShells,
    },
  }),
  checkCase({
    expected: false,
    id: "legend-blank-swatches",
    imageFile: "flare-legend-blank-swatches-pt.webp",
    input: {
      alt: "Mapa fictício com Tocantins em amarelo-claro, Goiás em amarelo, Mato Grosso em verde e Mato Grosso do Sul em verde-escuro.",
      language: "pt",
      scene: blankLegendMap,
    },
  }),
  checkCase({
    expected: true,
    id: "legend-labeled",
    imageFile: "flare-legend-labeled-pt.webp",
    input: { language: "pt", scene: labeledLegendMap },
  }),
];
