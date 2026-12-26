"use client";

import { useLanguageInSentence } from "@/components/given/given-title";
import { useChange } from "@/components/use-change";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { startLanguageAction, tickWorkAction } from "./today-actions";

type Props = { company: string; size?: "lg" | "sm"; workId: string };

export function TickButton({ company, kind, size = "sm", workId }: Props & { kind: string }) {
  const t = useExtracted();
  const { change, pending } = useChange();

  return (
    <Button
      busy={pending}
      onClick={() => change(() => tickWorkAction({ company, workId }))}
      size={size}
      variant={size === "lg" ? "default" : "outline"}
    >
      {kind === "news"
        ? t({ description: "A button. They read what changed in a course.", message: "Got it" })
        : t({
            description: "[completion-status] Somebody did this.",
            id: "studyItemDone",
            message: "Done",
          })}
    </Button>
  );
}

export function LanguageButton({
  company,
  language,
  size = "sm",
  workId,
}: Props & { language: string }) {
  const t = useExtracted();
  const nameOf = useLanguageInSentence();
  const { change, pending } = useChange();

  const goal = t({
    description:
      "What somebody's private Zoonk opens with, after “I want to”. {language} is a language's name.",
    message: "learn {language}",
    values: { language: nameOf(language) },
  });

  return (
    <Button
      busy={pending}
      onClick={() => change(() => startLanguageAction({ company, goal, workId }))}
      size={size}
      variant={size === "lg" ? "default" : "outline"}
    >
      {t({
        description: "[start-button] Begins an activity, lesson, goal, or other learning flow.",
        message: "Start",
      })}
    </Button>
  );
}
