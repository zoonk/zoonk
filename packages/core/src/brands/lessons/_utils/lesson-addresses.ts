/** Long enough that two lessons of one course never share it. */
const ID_END = 8;

const toLongAddress = ({ id, slug }: { id: string; slug: string }) =>
  `${slug}-${id.slice(-ID_END)}`;

/** Whether a lesson was opened at this address while another one of its course had its own. */
export const hadAddress = ({ id }: { id: string }, address: string) =>
  address.endsWith(`-${id.slice(-ID_END)}`);

/**
 * Each lesson's address within its course, by its id. A lesson made elsewhere can bring an address
 * another one has here: the older keeps it, whatever order they stand in, so no saved link moves.
 */
export function toLessonAddresses(
  lessons: readonly { id: string; slug: string }[],
): ReadonlyMap<string, string> {
  const owners = new Map(
    lessons
      .toSorted((one, other) => (one.id < other.id ? 1 : -1))
      .map(({ id, slug }) => [slug, id] as const),
  );

  return new Map(
    lessons.map((lesson) => [
      lesson.id,
      owners.get(lesson.slug) === lesson.id ? lesson.slug : toLongAddress(lesson),
    ]),
  );
}
