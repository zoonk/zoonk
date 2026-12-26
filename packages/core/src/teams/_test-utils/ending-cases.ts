const PLANS = ["card", "contract"] as const;

/** The first two end it at that moment. The others leave it on until midnight. */
const ENDS = {
  card: [
    "its owner deletes their account",
    "it closes and opens again",
    "Stripe ends it",
    "a contract comes tomorrow",
  ],
  contract: [
    "its owner deletes their account",
    "our team ends it today",
    "a contract comes tomorrow",
  ],
} as const;

const AT_ONCE: ReadonlySet<string> = new Set<EndingCase["end"]>([
  "its owner deletes their account",
  "it closes and opens again",
]);

const WHO_ASKS = ["nobody", "Zoe asks to join", "Zoe asks, deletes and Yan asks"] as const;

const WHO_MOVES = [
  "nobody",
  "Kim is let in",
  "Jo is taken out",
  "Jo is taken out and back",
  "Kim's import is undone",
] as const;

const WHENS = ["before", "at once", "after", "the next day"] as const;

/** When its bill is worked out: always by the next day. */
const JOBS = ["right after it ended", "after who came or left", "the next day"] as const;

export type EndingCase = {
  end: (typeof ENDS)[keyof typeof ENDS][number];
  /** Everybody else left the day before. */
  isAlone: boolean;
  /** Nothing of ours hears of it before our job or somebody else finds it. */
  isLost: boolean;
  job: (typeof JOBS)[number];
  plan: (typeof PLANS)[number];
  when: (typeof WHENS)[number];
  who: (typeof WHO_ASKS)[number] | (typeof WHO_MOVES)[number];
};

export const endsAtOnce = ({ end }: EndingCase) => AT_ONCE.has(end);

/** Our team and a contract that comes are ours to write, and nobody has to tell us. */
const canBeLost = (end: EndingCase["end"]) =>
  end !== "our team ends it today" && end !== "a contract comes tomorrow";

export function listEndingCases(): EndingCase[] {
  return PLANS.flatMap((plan) =>
    ENDS[plan].flatMap((end) => {
      const isDeleted = end === "its owner deletes their account";
      const people: readonly EndingCase["who"][] = isDeleted ? WHO_ASKS : WHO_MOVES;

      return people.flatMap((who) =>
        (who === "nobody" ? (["before"] as const) : WHENS).flatMap((when) =>
          JOBS.flatMap((job) =>
            (canBeLost(end) ? [false, true] : [false]).flatMap((isLost) =>
              (isDeleted ? [false, true] : [false]).map((isAlone) => ({
                end,
                isAlone,
                isLost,
                job,
                plan,
                when,
                who,
              })),
            ),
          ),
        ),
      );
    }),
  );
}

export const nameEndingCase = ({ end, isAlone, isLost, job, plan, when, who }: EndingCase) =>
  [
    `a ${plan}${isAlone ? " with nobody else there" : ""}`,
    `${end}${isLost ? ", and nothing tells us" : ""}`,
    `${who} ${when}`,
    `billed ${job}`,
  ].join(": ");
