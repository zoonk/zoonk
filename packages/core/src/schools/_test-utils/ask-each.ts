import { type CapabilityCase } from "./capability-cases";
import { type Persona, type SchoolWorld } from "./school-world";

/** What each person hears, all at once. A change that's put back has one of them try it at a time. */
export async function askEach<Answer>({
  ask,
  people,
  undo,
  world,
}: {
  ask: (persona: Persona) => Promise<Answer>;
  people: readonly Persona[];
  undo: CapabilityCase["undo"];
  world: SchoolWorld;
}): Promise<Answer[]> {
  if (!undo) {
    return Promise.all(people.map((persona) => ask(persona)));
  }

  return people.reduce<Promise<Answer[]>>(async (earlier, persona) => {
    const done = await earlier;
    const answer = await ask(persona);

    await undo(world);

    return [...done, answer];
  }, Promise.resolve([]));
}
