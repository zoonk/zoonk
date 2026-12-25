const ACTS = [
  "accepts an invitation to own it",
  "asks by their domain",
  "deletes",
  "is banned for good",
  "is let back",
  "is taken out",
  "leaves tomorrow",
  "makes Mo an owner",
  "steps down",
] as const;

/** What comes of a deletion. When it fails the account stays, and what waited for the response still runs. */
const DELETIONS = ["works", "loses what comes after it", "fails"] as const;

const TEAMS = {
  "one owner": ["Ada"],
  "one owner, a manager": ["Ada", "Kai"],
  "one owner, another who waits for a place": ["Ada", "Lu"],
  "one owner, two managers": ["Ada", "Kai", "Jo"],
  "two owners": ["Ada", "Bo"],
  "two owners, a manager": ["Ada", "Bo", "Kai"],
  "two owners, two managers": ["Ada", "Bo", "Kai", "Jo"],
} as const;

/** Whoever is on its list from the start. */
export type OnList = "Ada" | "Bo" | "Jo" | "Kai" | "Lu" | "Mo";
export type Name = OnList | "Nia" | "Zoe";
export type Act = { what: (typeof ACTS)[number]; who: Name };

export type OwnerCase = {
  deletion: (typeof DELETIONS)[number];
  first: Act;
  job: "late" | "on time";
  /** Whose last day was yesterday, before our job ended their stay. */
  passed: OnList | "nobody";
  second: Act;
  team: keyof typeof TEAMS;
  when: "after" | "at once";
};

export const listTeam = (team: OwnerCase["team"]): readonly OnList[] => TEAMS[team];

/** Whoever waits for a place can't press anything there. */
const OF_WHO_WAITS = new Set<Act["what"]>([
  "deletes",
  "is banned for good",
  "is let back",
  "is taken out",
]);

function canBeOf(what: Act["what"], who: Name): boolean {
  if (what === "asks by their domain" || what === "accepts an invitation to own it") {
    return false;
  }

  return who === "Lu"
    ? OF_WHO_WAITS.has(what)
    : what !== "makes Mo an owner" || who === "Ada" || who === "Bo";
}

/**
 * Mo learns there, and can be made an owner. Nia was invited to own it. Zoe has an email of the same company, and
 * nobody there knows her.
 */
function listActs(team: OwnerCase["team"]): Act[] {
  const own = TEAMS[team].flatMap((who) =>
    ACTS.filter((what) => canBeOf(what, who)).map((what): Act => ({ what, who })),
  );

  return [
    ...own,
    { what: "deletes", who: "Mo" },
    { what: "accepts an invitation to own it", who: "Nia" },
    { what: "asks by their domain", who: "Zoe" },
    { what: "deletes", who: "Zoe" },
  ];
}

const isSame = (a: Act, b: Act) => a.what === b.what && a.who === b.who;

export function listOwnerCases(): OwnerCase[] {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The keys of `TEAMS`.
  const teams = Object.keys(TEAMS) as OwnerCase["team"][];

  return teams.flatMap((team) => {
    const acts = listActs(team);

    return acts.flatMap((first) =>
      acts
        .filter((second) => !isSame(first, second))
        .flatMap((second) => {
          const hasDeletion = first.what === "deletes" || second.what === "deletes";

          const each = (["after", "at once"] as const).flatMap((when) =>
            (hasDeletion ? DELETIONS : ([DELETIONS[0]] as const)).flatMap((deletion) =>
              (["on time", "late"] as const).map((job): OwnerCase => ({
                deletion,
                first,
                job,
                passed: "nobody",
                second,
                team,
                when,
              })),
            ),
          );

          // One after the other is enough here: two at once are one of them first.
          const inTurn = each.filter(
            ({ deletion, when }) => when === "after" && deletion === "works",
          );

          return [
            ...each,
            ...TEAMS[team].flatMap((passed) => inTurn.map((one) => ({ ...one, passed }))),
          ];
        }),
    );
  });
}

const nameAct = ({ what, who }: Act) => `${who} ${what}`;

export const nameOwnerCase = ({ deletion, first, job, passed, second, team, when }: OwnerCase) =>
  `${team}, last day passed for ${passed}: ${nameAct(first)}, ${when} ${nameAct(second)}, a deletion ${deletion}, job ${job}`;
