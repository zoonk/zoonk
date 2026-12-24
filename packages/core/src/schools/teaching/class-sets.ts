import { type SchoolClass } from "@zoonk/ai/tasks/schools/school-class-schema";

type Bring = SchoolClass["bring"];
type Who = Bring[number]["who"];

const PAIR = 2;
/** What a teacher packs once comes first, then what's handed out, the fewest first. */
const ORDER: readonly Who[] = ["class", "group", "pair", "student"];

/** How many pairs or groups a class makes. One left over joins a pair, and a bigger group goes one short. */
export function countGroups({
  groupSize,
  students,
}: {
  groupSize: number;
  students: number;
}): number {
  const count = groupSize === PAIR ? Math.floor(students / PAIR) : Math.ceil(students / groupSize);
  return Math.max(1, count);
}

export type ClassSet = {
  /** How many of it to bring. Null for the class's own, or when nobody knows the class. */
  count: number | null;
  things: string[];
  who: Who;
};

/** What to bring, by who needs it, counted for the class it's for. A plan only says what one of them needs. */
export function listClassSets({
  bring,
  groupSize,
  students,
}: {
  bring: Bring;
  groupSize: SchoolClass["activity"]["groupSize"];
  /** Null in the library, where there's no class. */
  students: number | null;
}): ClassSet[] {
  const sizes = { class: null, group: groupSize, pair: PAIR, student: 1 } as const;

  return ORDER.flatMap((who) => {
    const things = bring.filter((one) => one.who === who).map(({ thing }) => thing);
    const size = sizes[who];
    const count = students && size ? countGroups({ groupSize: size, students }) : null;
    return things.length > 0 ? [{ count, things, who }] : [];
  });
}
