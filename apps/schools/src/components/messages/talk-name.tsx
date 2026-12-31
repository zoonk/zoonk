import { useExtracted } from "next-intl";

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
    /** Null for somebody who works at the school. */
    relation: string | null;
  }): string => {
    const [child] = aboutChildren;

    if (!child) {
      return name;
    }

    return t({
      description:
        "Who a conversation is with: {name} is an adult and {child} a student. {relation} is who one is to the other, and `other` is a teacher or somebody else at the school.",
      message:
        "{relation, select, aunt {{name}, {child}’s aunt} father {{name}, {child}’s father} grandfather {{name}, {child}’s grandfather} grandmother {{name}, {child}’s grandmother} guardian {{name}, {child}’s guardian} mother {{name}, {child}’s mother} uncle {{name}, {child}’s uncle} other {{name}, about {child}}}",
      values: { child, name, relation: relation ?? "other" },
    });
  };
}

export function TalkName(props: Parameters<ReturnType<typeof useTalkName>>[0]) {
  return useTalkName()(props);
}
