import { cards } from "./cards";
import { classDiaryBrazil } from "./class-diaries";
import { planInEnglish, planInTurkish } from "./plans";
import { reportCardBrazil, reportCardBySkill, reportCardUs } from "./report-cards";
import { type Sample } from "./schools";
import { answerSheetLetter, test } from "./tests";
import { worksheet } from "./worksheets";

/** One of each document, from invented schools. */
export const SAMPLES: Sample[] = [
  planInEnglish,
  planInTurkish,
  worksheet,
  test,
  answerSheetLetter,
  reportCardBrazil,
  reportCardUs,
  reportCardBySkill,
  classDiaryBrazil,
  cards,
];
