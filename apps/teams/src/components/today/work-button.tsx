"use client";

import { useCompany } from "@/components/app/company-context";
import { useChange } from "@/components/use-change";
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
        ? t({ description: "[button] They read what changed in a course.", message: "Got it" })
        : t("Done")}
    </Button>
  );
}

/** Marks it started here, and goes on in their own Zoonk, where the language is learned. */
export function LanguageButton({ company, size = "sm", workId }: Props) {
  const t = useExtracted();
  const open = useCompany();
  const { change, pending } = useChange();

  return (
    <Button
      busy={pending}
      onClick={() =>
        change(() => startLanguageAction({ company, workId }), {
          onReady: () => {
            if (open) {
              globalThis.location.assign(open.ownZoonkUrl);
            }
          },
        })
      }
      size={size}
      variant={size === "lg" ? "default" : "outline"}
    >
      {t("Start")}
    </Button>
  );
}
