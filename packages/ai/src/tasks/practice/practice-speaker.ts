import { type PracticeScene } from "./practice-page";

/** What the other person knows as they speak. Their limit isn't in it, so they can't let it slip. */
export type PracticeSpeaker = Pick<PracticeScene, "hides" | "person" | "story" | "wants">;

export function describePerson({ person }: Pick<PracticeSpeaker, "person">): string {
  const age = person.age === null ? "" : `, ${person.age}`;
  return `${person.name}${age}, a ${person.gender}. ${person.about}. ${person.relation}.`;
}
