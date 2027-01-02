import { type InspectorFile } from "@zoonk/core/teams/proof/inspector";
import { useExtracted } from "next-intl";
import { type Requirement } from "./part-words";

export type WhatsLeft = NonNullable<Requirement["missing"][number]["left"]>;

export function useWhatsLeftWords(): Record<WhatsLeft, string> {
  const t = useExtracted();

  const signature = t({
    description:
      "Beside somebody who finished a training but for their signature, or before the names of several.",
    message: "Signature left",
  });

  return {
    lessons: t({
      description:
        "Beside somebody a person taught in a room, who still has the course's lessons to do on a screen, or before the names of several.",
      message: "Taught in person. Lessons left",
    }),
    practice: t({
      description:
        "Beside somebody a person taught in a room, who still has to practice a conversation, or before the names of several.",
      message: "Taught in person. Practice left",
    }),
    sheet: signature,
    signature,
  };
}

type Missing = InspectorFile["trainings"][number]["missing"];

export function useMissingGroups(missing: Missing) {
  const t = useExtracted();
  const words = useWhatsLeftWords();
  const waiting = missing.filter(({ excused }) => !excused);
  const groups = Map.groupBy(waiting, ({ left }) => left && words[left]);

  const toLeft = (what: string, people: Missing) => ({
    label: t({
      description:
        "What some people still have to do in a training, and how many they are. {what} is such as 'Signature left'.",
      message: "{what}, {count, number}",
      values: { count: people.length, what },
    }),
    people,
  });

  return {
    excused: missing.filter(({ excused }) => excused),
    left: [...groups].flatMap(([what, people]) => (what ? [toLeft(what, people)] : [])),
    nothingYet: groups.get(null) ?? [],
  };
}
