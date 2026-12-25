const ACTS = [
  "deletes",
  "is taken out",
  "leaves tomorrow",
  "makes Mo an owner",
  "steps down",
] as const;

const TEAMS = {
  "one owner": ["Ada"],
  "one owner, a manager": ["Ada", "Kai"],
  "one owner, two managers": ["Ada", "Kai", "Jo"],
  "two owners": ["Ada", "Bo"],
  "two owners, a manager": ["Ada", "Bo", "Kai"],
  "two owners, two managers": ["Ada", "Bo", "Kai", "Jo"],
} as const;

export type Name = "Ada" | "Bo" | "Jo" | "Kai" | "Mo";
export type Act = { what: (typeof ACTS)[number]; who: Name };

export type OwnerCase = {
  first: Act;
  job: "late" | "on time";
  second: Act;
  team: keyof typeof TEAMS;
  when: "after" | "at once";
  /** What a deletion does about companies is undone, and only the account goes. */
  write: "fails half way" | "works";
};

export const listTeam = (team: OwnerCase["team"]): readonly Name[] => TEAMS[team];

/** Mo learns there, and can be made an owner. */
function listActs(team: OwnerCase["team"]): Act[] {
  const own = TEAMS[team].flatMap((who) =>
    ACTS.filter((what) => what !== "makes Mo an owner" || who === "Ada" || who === "Bo").map(
      (what): Act => ({ what, who }),
    ),
  );

  return [...own, { what: "deletes", who: "Mo" }];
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

          return (["after", "at once"] as const).flatMap((when) =>
            (hasDeletion ? (["works", "fails half way"] as const) : (["works"] as const)).flatMap(
              (write) =>
                (["on time", "late"] as const).map((job): OwnerCase => ({
                  first,
                  job,
                  second,
                  team,
                  when,
                  write,
                })),
            ),
          );
        }),
    );
  });
}

const nameAct = ({ what, who }: Act) => `${who} ${what}`;

export const nameOwnerCase = ({ first, job, second, team, when, write }: OwnerCase) =>
  `${team}: ${nameAct(first)}, ${when} ${nameAct(second)}, the write ${write}, job ${job}`;
