import { DAYS_PER_WEEK } from "@zoonk/utils/date";

const MONTH = 30;
const FOUR_MONTHS = 120;

/** How many days a word waits before it returns, one step further each time the learner recalls it. */
export const WORD_INTERVAL_DAYS = [
  1,
  3,
  DAYS_PER_WEEK,
  2 * DAYS_PER_WEEK,
  MONTH,
  2 * MONTH,
  FOUR_MONTHS,
];
