"use client";

import { useCompany } from "@/components/app/company-context";
import { useLanguageName } from "@/components/given/given-title";
import { useChange } from "@/components/use-change";
import { getOwnGoalPath, toOwnZoonk } from "@/lib/own-zoonk";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { startLanguageAction, tickWorkAction } from "./today-actions";

type Props = { company: string; size?: "lg" | "sm"; workId: string };

/** For something they do, somebody they meet, or what changed in a course: they say it's done. */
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

/** Marks it started here, and goes on in their own Zoonk, where the language is learned. */
export function LanguageButton({ company, size = "sm", workId }: Props) {
  const t = useExtracted();
  const open = useCompany();
  const nameOf = useLanguageName();
  const { change, pending } = useChange();

  return (
    <Button
      busy={pending}
      onClick={() =>
        change(() => startLanguageAction({ company, workId }), {
          onReady: ({ language }) => {
            if (open) {
              const goal = t({
                description:
                  "What somebody's private Zoonk opens with, after “I want to”. {language} is a language's name.",
                message: "learn {language}",
                values: { language: nameOf(language) },
              });

              globalThis.location.assign(toOwnZoonk(open.ownZoonkUrl, getOwnGoalPath(goal)));
            }
          },
        })
      }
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
