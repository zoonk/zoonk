/** Everything, for a school that pays nothing yet. */
export const TRIAL = {
  endsOn: "2099-12-31",
  people: 300,
  plan: "schoolAndLessons",
  startsOn: "2020-01-01",
} as const;

export const CONTRACT = {
  ...TRIAL,
  price: {
    amount: 100_000,
    currency: "USD",
    payEveryMonths: null,
    payHow: "check",
    unit: "everyone",
  },
} as const;
