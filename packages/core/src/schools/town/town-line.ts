/** One school opened from a line of an official list, the confirmed one first and then the oldest. */
type OpenedLine = {
  id: string;
  isConfirmed: boolean;
  logins: readonly unknown[];
  parentId: string | null;
};

type TownAsk = { refusedAt: Date | null; schoolId: string };

export const LINE_STATES = ["asked", "elsewhere", "free", "here", "opened", "saidNo"] as const;
export type LineState = (typeof LINE_STATES)[number];

type Line = {
  /** Adding it makes a school of the town's own, with nobody in it. */
  adds: boolean;
  /** The one the town asks, when somebody opened it already. */
  askId: string | null;
  state: LineState;
};

export const isInUse = ({ logins }: Pick<OpenedLine, "logins">) => logins.length > 0;

/**
 * What a town may do with an official school. Anybody can open one, so what somebody nobody confirmed says, or
 * doesn't, never keeps the town from its own: it's asked, and the town has an empty one beside it, whose place it
 * takes once the office lets it in. Only one our team confirmed is waited for, and its no is the school's.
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

  if (own.some((school) => isInUse(school))) {
    return { adds: false, askId: null, state: "here" };
  }

  // Our team opened one that nobody is in yet: whoever comes in answers.
  const others = schools.filter(({ parentId }) => parentId !== townId);
  const opened = others.filter((school) => isInUse(school));
  const candidates = opened.length > 0 || own.length > 0 ? opened : others;

  if (candidates.some(({ id }) => askOf(id)?.refusedAt === null)) {
    return { adds: false, askId: null, state: "asked" };
  }

  const next = candidates.find(({ id }) => !askOf(id));

  if (next && !next.parentId) {
    const adds = own.length === 0 && isInUse(next) && !next.isConfirmed;
    return { adds, askId: next.id, state: "opened" };
  }

  if (own.length > 0) {
    return { adds: false, askId: null, state: "here" };
  }

  if (next) {
    return { adds: false, askId: null, state: "elsewhere" };
  }

  return candidates.some(({ isConfirmed }) => isConfirmed)
    ? { adds: false, askId: null, state: "saidNo" }
    : { adds: true, askId: null, state: "free" };
}
