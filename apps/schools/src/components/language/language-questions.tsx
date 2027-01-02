"use client";

import { Door } from "@/components/look/doors";
import { type Asking, ListQuestion } from "@/components/setup/list-question";
import { keepOnLine } from "@/lib/keep-on-line";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { LanguageDoors, listFirstLanguages } from "./language-doors";
import { type LanguageOptions } from "./language-options";
import { type Duolingo, NO_LANGUAGE, type Said } from "./learned-language";
import { listReaders } from "./list-readers";

type Props = {
  asking: Asking;
  languages: LanguageOptions;
  name: string;
  onSay: (said: Said) => void;
};

/** What a class learns, where its report doesn't say or names a language we don't teach. */
export function LearnsQuestion({ asking, languages, name, onSay }: Props) {
  const t = useExtracted();
  const [all, setAll] = useState(false);

  return (
    <ListQuestion
      asking={asking}
      picture={null}
      title={t({
        description:
          "Asks a teacher which language one of their classes learns. {name} is a class.",
        message: "What is {name} learning?",
        values: { name: keepOnLine(name) },
      })}
      wide
    >
      <LanguageDoors
        languages={all ? languages : listFirstLanguages(languages)}
        toOpen={(code) => ({ onClick: () => onSay({ to: code }) })}
      >
        {!all && (
          <Door
            kind="unknown"
            open={{ onClick: () => setAll(true) }}
            title={t("Another language")}
          />
        )}
        <Door
          kind="wall"
          open={{ onClick: () => onSay({ to: NO_LANGUAGE }) }}
          title={t({
            description:
              "Last choice of a list of languages, for a class that won't learn one here.",
            message: "No language",
          })}
        />
      </LanguageDoors>
    </ListQuestion>
  );
}

/** Where a class learns the language its school teaches in, its lessons are in the one most of its students read at home. */
export function ReadsQuestion({
  asking,
  duolingo: { readers, teaches },
  languages,
  name,
  onSay,
}: Props & { duolingo: Duolingo }) {
  const t = useExtracted();

  return (
    <ListQuestion
      asking={asking}
      picture={null}
      title={t({
        description:
          "Asks a teacher which language most students of one class read at home. {name} is a class.",
        message: "Which language do most of {name} read at home?",
        values: { name: keepOnLine(name) },
      })}
      wide
    >
      <LanguageDoors
        languages={listReaders({ languages, readers, target: teaches })}
        toOpen={(code) => ({ onClick: () => onSay({ reads: code }) })}
      >
        <Door
          kind="wall"
          open={{ onClick: () => onSay({ to: NO_LANGUAGE }) }}
          title={t({
            description:
              "Last choice of a list of languages a class reads at home, with no Skip beside it. The class comes without language lessons.",
            message: "None of these",
          })}
        />
      </LanguageDoors>
    </ListQuestion>
  );
}
