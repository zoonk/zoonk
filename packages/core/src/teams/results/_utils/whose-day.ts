type WithDay = { dueOn: Date | null };

/**
 * Of everybody who still has something, the ones a message is about now, and their day: whoever's day is today or
 * passed, or else whoever shares the next one. Somebody with a later day is never told a sooner one.
 */
export function findWhoseDay<Person extends WithDay>(
  people: readonly Person[],
  today: Date,
): { dueOn: Date | null; people: Person[] } {
  const reached = people.filter(({ dueOn }) => dueOn !== null && dueOn <= today);

  if (reached.length > 0) {
    const isToday = reached.some(({ dueOn }) => Number(dueOn) === Number(today));
    return { dueOn: isToday ? today : null, people: reached };
  }

  const days = people.flatMap(({ dueOn }) => (dueOn ? [dueOn.getTime()] : []));
  const next = days.length > 0 ? Math.min(...days) : null;

  return {
    dueOn: next === null ? null : new Date(next),
    people: people.filter(({ dueOn }) => (dueOn?.getTime() ?? null) === next),
  };
}
