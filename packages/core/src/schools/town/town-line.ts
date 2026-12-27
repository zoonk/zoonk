/** One school opened from a line of an official list, the confirmed one first and then the oldest. */
type OpenedLine = { id: string; logins: readonly unknown[]; name: string; parentId: string | null };

type TownAsk = { refusedAt: Date | null; schoolId: string };

export const LINE_STATES = ["asked", "elsewhere", "free", "here", "opened", "saidNo"] as const;
export type LineState = (typeof LINE_STATES)[number];

type Line = {
  /** The one the town asks, when somebody opened it already. */
  ask: OpenedLine | null;
  state: LineState;
};

/**
 * What a town may do with an official school. Nobody but the town's own office is ever in what a town adds, so one
 * that somebody opened is asked, whoever they are, and one that said no isn't asked again. While another copy of the
 * same school never said no, that one is.
 */
export function readTownLine({
  asks,
  schools,
  townId,
}: {
  asks: readonly TownAsk[];
  schools: readonly OpenedLine[];
  townId: string;
}): Line {
  const own = schools.filter(({ parentId }) => parentId === townId);
  const askOf = (id: string) => asks.find(({ schoolId }) => schoolId === id);
  const isIn = ({ logins }: OpenedLine) => logins.length > 0;

  if (own.some((school) => isIn(school))) {
    return { ask: null, state: "here" };
  }

  // Our team opened one that nobody is in yet: whoever comes in answers.
  const others = schools.filter(({ parentId }) => parentId !== townId);
  const opened = others.filter((school) => isIn(school));
  const candidates = opened.length > 0 || own.length > 0 ? opened : others;

  if (candidates.some(({ id }) => askOf(id)?.refusedAt === null)) {
    return { ask: null, state: "asked" };
  }

  const next = candidates.find(({ id }) => !askOf(id));

  if (next && !next.parentId) {
    return { ask: next, state: "opened" };
  }

  if (own.length > 0) {
    return { ask: null, state: "here" };
  }

  if (next) {
    return { ask: null, state: "elsewhere" };
  }

  return { ask: null, state: candidates.length > 0 ? "saidNo" : "free" };
}
