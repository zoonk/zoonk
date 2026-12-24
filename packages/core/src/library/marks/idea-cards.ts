type Card = { ideaIndex: number | null; isTeaching: boolean };

/** The unnamed teaching screen where an idea without a card belongs: after the ideas before it, before those after. */
function findFreeCard({ cards, idea }: { cards: readonly Card[]; idea: number }): number {
  const isBefore = ({ ideaIndex }: Card) => ideaIndex !== null && ideaIndex < idea;
  const isAfter = ({ ideaIndex }: Card) => ideaIndex !== null && ideaIndex > idea;

  const start = cards.findLastIndex((card) => card.isTeaching && isBefore(card)) + 1;
  const next = cards.findIndex((card, index) => index >= start && card.isTeaching && isAfter(card));
  const end = next === -1 ? cards.length : next;

  return cards.findLastIndex(
    ({ ideaIndex, isTeaching }, index) =>
      index >= start && index < end && isTeaching && ideaIndex === null,
  );
}

/**
 * The learner sees "Idea 2 of 4" above a screen, so each idea of the list needs a screen that teaches
 * it, or the count skips one. An idea without its own takes the unnamed screen in its place; when
 * there's none, it was taught inside another idea's screen, so it joins that idea.
 */
export function giveIdeasCards<Idea extends { text: string }>({
  cards,
  ideas,
}: {
  cards: readonly Card[];
  ideas: readonly Idea[];
}): { ideaIndexes: (number | null)[]; ideas: Idea[] } {
  const named = ideas.reduce<readonly Card[]>((current, _idea, index) => {
    const isTaught = current.some((card) => card.isTeaching && card.ideaIndex === index);
    const free = isTaught ? -1 : findFreeCard({ cards: current, idea: index });

    return free === -1 ? current : current.with(free, { ideaIndex: index, isTeaching: true });
  }, cards);

  const taught = ideas.flatMap((_idea, index) =>
    named.some((card) => card.isTeaching && card.ideaIndex === index) ? [index] : [],
  );

  const [first] = taught;

  if (first === undefined) {
    return { ideaIndexes: cards.map(({ ideaIndex }) => ideaIndex), ideas: [...ideas] };
  }

  /** Where each idea ends up in the list that's left. */
  const homes = ideas.map((_idea, index) =>
    Math.max(
      taught.findLastIndex((kept) => kept <= index),
      0,
    ),
  );

  return {
    ideaIndexes: named.map(({ ideaIndex }) =>
      ideaIndex === null ? null : (homes[ideaIndex] ?? null),
    ),
    ideas: taught.flatMap((kept, position) => {
      const idea = ideas[kept];

      const text = ideas
        .filter((_idea, index) => homes[index] === position)
        .map((joined) => joined.text)
        .join(" ");

      return idea ? [{ ...idea, text }] : [];
    }),
  };
}
