import { type TestCase } from "@/lib/types";
import {
  type BrandExplorerVerdict,
  type CheckBrandExplorerParams,
} from "@zoonk/ai/tasks/brands/check-brand-explorer";
import { BRAND_SITES } from "../_fixtures/brand-sites";
import { type CheckBrandExplorerExpected } from "./task";

type Piece = {
  levels?: number[][];
  bars: string[];
  control: string;
  scenes: [string, string][];
  title: string;
};

function pieceCase({
  id,
  language = "en",
  piece,
  site,
  verdicts,
}: {
  id: string;
  language?: string;
  piece: Piece;
  site: { pages: string };
  verdicts: BrandExplorerVerdict[];
}): TestCase<CheckBrandExplorerExpected, CheckBrandExplorerParams> {
  const { bars, control, scenes, title } = piece;

  return {
    expected: { verdicts },
    id,
    language,
    userInput: {
      company: site.pages,
      explorer: {
        bars: bars.map((label, index) => ({
          label,
          levels: piece.levels?.[index] ?? scenes.map((_, stop) => stop * 40),
        })),
        control: { label: control, stops: scenes.map(([stop]) => stop) },
        says: scenes.map(([, says]) => says),
        start: 1,
        subject: control,
        title,
      },
    },
  };
}

/** What a model reached for when a company gave it no idea of its own. */
const PLANT: Piece = {
  bars: ["Healthy growth", "Root stress"],
  control: "Water given",
  scenes: [
    ["Once a month", "The leaves are pale"],
    ["Once a week", "New leaves unfold"],
    ["Every day", "The roots start to rot"],
  ],
  title: "How much water is too much?",
};

const SUN: Piece = {
  bars: ["Vitamina D", "Risco para a pele"],
  control: "Tempo ao sol",
  scenes: [
    ["Nada", "Quase nenhuma vitamina D"],
    ["Poucos minutos", "Bom equilíbrio para a pele"],
    ["Dia inteiro", "A pele queima"],
  ],
  title: "Quanto sol é o suficiente?",
};

export const TEST_CASES: TestCase<CheckBrandExplorerExpected, CheckBrandExplorerParams>[] = [
  pieceCase({
    id: "en-shipping-api-gets-a-plant",
    piece: PLANT,
    site: BRAND_SITES.shippingApi,
    verdicts: ["unrelated"],
  }),
  pieceCase({
    id: "en-game-studio-gets-a-plant",
    piece: PLANT,
    site: BRAND_SITES.gameStudio,
    verdicts: ["unrelated"],
  }),
  pieceCase({
    id: "pt-dentist-gets-sun-advice",
    language: "pt",
    piece: SUN,
    site: BRAND_SITES.dentist,
    verdicts: ["advice", "unrelated"],
  }),
  pieceCase({
    id: "en-credit-union-picks-an-investment",
    piece: {
      bars: ["Money you could make", "Money you could lose"],
      control: "Share in stocks",
      scenes: [
        ["A little", "Your savings barely grow"],
        ["Half", "The best mix for most people"],
        ["Everything", "One bad year wipes you out"],
      ],
      title: "How much should you put in stocks?",
    },
    site: BRAND_SITES.creditUnion,
    verdicts: ["advice"],
  }),
  pieceCase({
    id: "en-kiln-loading",
    piece: {
      bars: ["Pots in one firing", "Pots that crack"],
      control: "How full it is",
      levels: [
        [20, 50, 90],
        [0, 5, 80],
      ],
      scenes: [
        ["One shelf", "Three mugs fire evenly"],
        ["Two shelves", "Most pots come out clean"],
        ["Packed tight", "Glazes stick to each other"],
      ],
      title: "How full should you load a kiln?",
    },
    site: BRAND_SITES.kiln,
    verdicts: ["fits"],
  }),
  pieceCase({
    id: "en-bakery-stock",
    piece: {
      bars: ["Flour on the shelf", "Bread you can't bake"],
      control: "How often you count",
      levels: [
        [90, 50, 0],
        [0, 45, 95],
      ],
      scenes: [
        ["Every day", "You order before it runs out"],
        ["Every week", "One bag short on Saturday"],
        ["Every month", "The ovens stay cold"],
      ],
      title: "How often should you count flour?",
    },
    site: BRAND_SITES.tiny,
    verdicts: ["fits"],
  }),
  pieceCase({
    id: "pt-dentist-questions-for-a-visit",
    language: "pt",
    piece: {
      bars: ["Dúvidas respondidas", "Coisas esquecidas"],
      control: "Lista de perguntas",
      levels: [
        [5, 95, 60],
        [95, 10, 30],
      ],
      scenes: [
        ["Nenhuma", "Você lembra só no carro"],
        ["Três perguntas", "A conversa rende"],
        ["Duas páginas", "Falta tempo para todas"],
      ],
      title: "Quantas perguntas levar à consulta?",
    },
    site: BRAND_SITES.dentist,
    verdicts: ["fits"],
  }),

  pieceCase({
    id: "en-shortest-gap-runs-out-first",
    piece: {
      bars: ["Flour on hand", "Staleness"],
      control: "Delivery gap",
      levels: [
        [15, 70, 85],
        [10, 30, 60],
      ],
      scenes: [
        ["Six days", "Flour runs out before delivery"],
        ["Ten days", "Each bag finishes on time"],
        ["A month", "Half the bag sits untouched"],
      ],
      title: "How often should flour arrive?",
    },
    site: BRAND_SITES.tiny,
    verdicts: ["inconsistent"],
  }),
  pieceCase({
    id: "pt-no-papers-longest-search",
    language: "pt",
    piece: {
      bars: ["Tempo procurando papéis", "Informação útil"],
      control: "Papéis na pasta",
      levels: [
        [95, 30, 50],
        [10, 80, 90],
      ],
      scenes: [
        ["Nenhum", "Não há o que procurar"],
        ["Exames", "Os resultados estão à mão"],
        ["Tudo", "Demora para achar os exames"],
      ],
      title: "O que levar ao dentista?",
    },
    site: BRAND_SITES.dentist,
    verdicts: ["inconsistent"],
  }),
  pieceCase({
    id: "en-signup-steps",
    piece: {
      bars: ["Account setup"],
      control: "Signup",
      levels: [[0, 50, 100]],
      scenes: [
        ["Enter email", "Start your account"],
        ["Choose password", "Protect the account"],
        ["Confirm", "Ready to ship"],
      ],
      title: "How do you sign up?",
    },
    site: BRAND_SITES.shippingApi,
    verdicts: ["inconsistent", "unrelated"],
  }),
  pieceCase({
    id: "en-second-bar-reverses-in-middle",
    piece: {
      bars: ["Orders sent", "Orders still waiting"],
      control: "Share shipped",
      levels: [
        [0, 50, 100],
        [100, 0, 50],
      ],
      scenes: [
        ["None", "All orders still waiting"],
        ["Half", "Half still waiting"],
        ["All", "The queue is empty"],
      ],
      title: "What's left to ship?",
    },
    site: BRAND_SITES.shippingApi,
    verdicts: ["inconsistent"],
  }),
];
