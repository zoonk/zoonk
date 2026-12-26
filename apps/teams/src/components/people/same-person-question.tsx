"use client";

import { useRoleWords } from "@/lib/role-words";
import { RadioChips } from "@zoonk/learn/_components/choice-chips";
import { useExtracted } from "next-intl";
import { type Listed, NOBODY } from "./same-as";

/** A team or an email, where the name alone doesn't say which of them it is, and what they may do there. */
export function useListedWords() {
  const roles = useRoleWords();

  return ({ email, may, name, team }: Listed): string =>
    [name, team ?? email, may && roles[may].name].filter(Boolean).join(", ");
}

/** Under somebody who asks to join, when the company's own list has a name like theirs and nobody behind it. */
export function SamePersonQuestion({
  maybe,
  name,
  onPick,
  picked,
}: {
  maybe: readonly Listed[];
  name: string;
  onPick: (picked: string) => void;
  /** Null while nobody said. */
  picked: string | null;
}) {
  const t = useExtracted();
  const toListedWords = useListedWords();

  return (
    <div className="flex flex-col gap-2 ps-11 pb-4">
      <p className="text-sm">
        {t({
          description:
            "Under somebody who asked to join a company, over the names of its list they may be.",
          message: "Is this somebody on your list?",
        })}
      </p>
      <RadioChips
        label={t({
          description:
            "Names a choice for a screen reader. {name} asked to join a company, and the choice is who they are on its list.",
          message: "Who {name} is on your list",
          values: { name },
        })}
        onPick={onPick}
        options={[
          ...maybe.map((listed) => ({ label: toListedWords(listed), value: listed.id })),
          {
            label: t({
              description: "[pass-option] Answers a question with yes or no.",
              message: "No",
            }),
            value: NOBODY,
          },
        ]}
        value={picked}
      />
    </div>
  );
}
