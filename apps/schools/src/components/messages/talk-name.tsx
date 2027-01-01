import { useExtracted } from "next-intl";

const RELATIONS = new Set([
  "aunt",
  "father",
  "grandfather",
  "grandmother",
  "guardian",
  "mother",
  "uncle",
]);

/** False for a word the school wrote itself, which no phrase of ours can hold. */
export const isOurRelation = (relation: string) => RELATIONS.has(relation);

/** Who somebody is to a child comes before what they wrote: "Jill Moss, Ava's mother". */
export function useTalkName() {
  const t = useExtracted();

  return ({
    aboutChildren,
    name,
    relation,
  }: {
    /** What each is called. The first one names the talk. */
    aboutChildren: readonly string[];
    name: string;
    /** `teacher` for the child's own, and null for anybody else who works at the school. */
    relation: string | null;
  }): string => {
    const [child] = aboutChildren;

    if (!child) {
      return name;
    }

    return t({
      description:
        "Who somebody is, or who a conversation is with: {name} is an adult and {child} a student. {relation} is who one is to the other, and `other` is somebody at the school who isn't their teacher.",
      message:
        "{relation, select, aunt {{name}, {child}’s aunt} father {{name}, {child}’s father} grandfather {{name}, {child}’s grandfather} grandmother {{name}, {child}’s grandmother} guardian {{name}, {child}’s guardian} mother {{name}, {child}’s mother} teacher {{name}, {child}’s teacher} uncle {{name}, {child}’s uncle} other {{name}, about {child}}}",
      values: { child, name, relation: relation ?? "other" },
    });
  };
}

export function TalkName(props: Parameters<ReturnType<typeof useTalkName>>[0]) {
  return useTalkName()(props);
}
