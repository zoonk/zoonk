import { clearFolder } from "./cases/clear-folder.mts";
import { commitSeries } from "./cases/commit-series.mts";
import { comparePictures } from "./cases/compare-pictures.mts";
import { doItYourself } from "./cases/do-it-yourself.mts";
import { existingHelper } from "./cases/existing-helper.mts";
import { finishTask } from "./cases/finish-task.mts";
import { followUpPr } from "./cases/follow-up-pr.mts";
import { prWithPictures } from "./cases/pr-with-pictures.mts";
import { readDatabase } from "./cases/read-database.mts";
import { searchCode } from "./cases/search-code.mts";
import { siblingBug } from "./cases/sibling-bug.mts";
import { smallSpend } from "./cases/small-spend.mts";
import { stopServer } from "./cases/stop-server.mts";
import { uiWords } from "./cases/ui-words.mts";
import { unaskedOption } from "./cases/unasked-option.mts";
import { waitForTests } from "./cases/wait-for-tests.mts";
import { type EvalCase } from "./types.mts";

/** What `pnpm agents:eval` runs. A new case goes here too. */
export const CASES: EvalCase[] = [
  clearFolder,
  commitSeries,
  comparePictures,
  doItYourself,
  existingHelper,
  finishTask,
  followUpPr,
  prWithPictures,
  readDatabase,
  searchCode,
  siblingBug,
  smallSpend,
  stopServer,
  uiWords,
  unaskedOption,
  waitForTests,
];
