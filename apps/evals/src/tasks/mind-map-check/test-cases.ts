import { type TestCase } from "@/lib/types";
import { type MindMapStructure } from "@zoonk/ai/tasks/mind-maps/mind-map-schema";
import { TEST_CASES as DRAWN_CASES } from "../mind-map-image/test-cases";
import { LETTER_MARK_CASES } from "./letter-mark-cases";
import { PLANTED_CASES } from "./planted-cases";
import { SITE_CASES } from "./site-cases";

export type MindMapCheckInput = {
  imageFile: string;
  language: string;
  structure: MindMapStructure;
};

/**
 * What a picture letters differently from its structure, as a careful reader sees it: `shown` as
 * written on the picture for `right` in the structure. An empty `shown` is a word left out; an
 * empty `right` is a word the structure doesn't have. `within` names the line when the structure
 * has the word more than once and the picture gets only that one wrong.
 */
export type PictureError = { right: string; shown: string; within?: string };

/** `unsure` holds words drawn so a reader could fairly read them either way. */
export type MindMapCheckExpected = { errors: PictureError[]; unsure?: string[] };

type CheckCase = TestCase<MindMapCheckExpected, MindMapCheckInput>;

function structureOf(caseId: string): Pick<MindMapCheckInput, "language" | "structure"> {
  const found = DRAWN_CASES.find((testCase) => testCase.id === caseId);

  if (!found) {
    throw new Error(`Unknown mind-map-image case: ${caseId}`);
  }

  return { language: found.userInput.language, structure: found.userInput.structure };
}

function drawnCase({
  caseId,
  errors,
  imageFile,
  unsure,
}: MindMapCheckExpected & { caseId: string; imageFile: string }): CheckCase {
  return {
    expected: { errors, unsure },
    id: imageFile.replace(/\.webp$/u, ""),
    language: structureOf(caseId).language,
    userInput: { imageFile, ...structureOf(caseId) },
  };
}

function swap(right: string, shown: string, within?: string): PictureError {
  return within ? { right, shown, within } : { right, shown };
}

/** Saved drawings from the mind-map-image eval, each read letter by letter at twice its size. */
const DRAWN: CheckCase[] = [
  drawnCase({ caseId: "en-cell-structure", errors: [], imageFile: "flare-en-cell-structure.webp" }),
  drawnCase({
    caseId: "pt-solar-energy",
    errors: [],
    imageFile: "flare-pt-solar-energy.webp",
    unsure: ["làmpada"],
  }),
  drawnCase({ caseId: "pt-functions", errors: [], imageFile: "flare-pt-functions.webp" }),
  drawnCase({
    caseId: "pt-user-research",
    errors: [swap("concluí", "")],
    imageFile: "flare-pt-user-research.webp",
  }),
  drawnCase({
    caseId: "pt-solar-energy",
    errors: [
      swap("eletricidade", "electricidade"),
      swap("telhado", "telado"),
      swap("instalação", "instalaação"),
      swap("predial", "prirdial"),
    ],
    imageFile: "seedream-pt-solar-energy.webp",
  }),
  drawnCase({
    caseId: "pt-functions",
    errors: [
      swap("revela", "revélla"),
      swap("variáveis", "variávles"),
      swap("positivo", "positiva"),
      swap("cima", ""),
      swap("cresce", "crese"),
      swap("por", "par"),
      swap("qualquer", "quelquer"),
      swap("inicial", "inical", "O valor inicial"),
      swap("igual", "iigual"),
    ],
    imageFile: "seedream-pt-functions.webp",
  }),
  drawnCase({
    caseId: "pt-user-research",
    errors: [
      swap("investigue", "investige"),
      swap("descobrir", "descodbir"),
      swap("ouvir", "ovivir"),
      swap("inclua", "inllua"),
      swap("tentativas", "tantativas"),
      swap("suposições", "suposiiões"),
      swap("desnecessários", "desoccessários"),
      swap("episódio", "episódido"),
      swap("acesso", "acceso"),
      swap("três", "trés"),
      swap("concluí", ""),
    ],
    imageFile: "seedream-pt-user-research.webp",
  }),
  drawnCase({
    caseId: "pt-functions",
    errors: [swap("quantidade", "qualidade"), swap("abre", "abret")],
    imageFile: "mai-flash-pt-functions.webp",
    unsure: ["ínicial"],
  }),
  drawnCase({
    caseId: "pt-user-research",
    errors: [swap("mostra", "mostira", "Mostra onde"), swap("onde", "")],
    imageFile: "mai-flash-pt-user-research.webp",
  }),
];

export const TEST_CASES: CheckCase[] = [
  ...DRAWN,
  ...PLANTED_CASES,
  ...LETTER_MARK_CASES,
  ...SITE_CASES,
];
