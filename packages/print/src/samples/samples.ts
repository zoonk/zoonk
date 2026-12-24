import { cards } from "./cards";
import { planInEnglish, planInTurkish } from "./plans";
import { reportCardBrazil, reportCardUs } from "./report-cards";
import { type Sample } from "./schools";
import { answerSheetLetter, test } from "./tests";
import { worksheet } from "./worksheets";
import { writingSheet } from "./writing";

/** One of each document, from invented schools. */
export const SAMPLES: Sample[] = [
  planInEnglish,
  planInTurkish,
  worksheet,
  writingSheet,
  test,
  answerSheetLetter,
  reportCardBrazil,
  reportCardUs,
  cards,
];
