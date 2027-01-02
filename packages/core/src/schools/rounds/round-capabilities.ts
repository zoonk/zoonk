import { askRoundQuestions, seeAskedForRound } from "../library/ask-questions";
import { fixRoundKey, keepRoundKey } from "./correct-round";
import { addRoundTests, changeRound, changeRoundTest, draftRound, dropRound } from "./draft-round";
import { giveRound, moveRound, takeBackRound } from "./give-round";
import { listRoundCopies } from "./list-copies";
import { listRoundRooms } from "./list-rooms";
import { seeRound, seeRoundTest } from "./see-round";
import { seeRounds } from "./see-rounds";
import { seeTestsLeft } from "./see-tests-left";

/** A test many classes take at once, by the office that makes it: a town's, or one school's. */
export const ROUND_CAPABILITIES = [
  addRoundTests,
  askRoundQuestions,
  changeRound,
  changeRoundTest,
  draftRound,
  dropRound,
  fixRoundKey,
  giveRound,
  keepRoundKey,
  listRoundCopies,
  listRoundRooms,
  moveRound,
  seeAskedForRound,
  seeRound,
  seeRoundTest,
  seeRounds,
  seeTestsLeft,
  takeBackRound,
];
