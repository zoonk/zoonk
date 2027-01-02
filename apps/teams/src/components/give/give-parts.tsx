"use client";

import { Button } from "@zoonk/ui/components/button";
import { LinkIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type GiveChoices } from "./give-actions";
import { type GiveFrom, type NamedThing } from "./giving";

export type FormProps = {
  choices: GiveChoices | null;
  company: string;
  from: GiveFrom;
  onBack?: () => void;
  onDone: () => void;
  today: Date;
  what: NamedThing;
};

export function LinkButton({ busy, onClick }: { busy: boolean; onClick: () => void }) {
  const t = useExtracted();

  return (
    <Button busy={busy} className="w-fit" edge="start" onClick={onClick} variant="ghost">
      <LinkIcon aria-hidden="true" data-icon="inline-start" />
      {t({
        description:
          "A button. Gives a course and makes a link that brings people to it, for a group chat.",
        message: "Get a link for your group chat",
      })}
    </Button>
  );
}
