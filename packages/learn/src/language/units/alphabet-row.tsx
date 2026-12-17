"use client";

import { Button } from "@zoonk/ui/components/button";
import { safeAsync } from "@zoonk/utils/error";
import { LEFT, untilNavigation } from "@zoonk/utils/page-visit";
import { LanguagesIcon, SkipForwardIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
import {
  ListGroup,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
} from "../../_components/list-group";
import { ChangeSaveError } from "../../_components/save-error";

export type AlphabetLink = { href: string; pending: boolean; title: string };

export function AlphabetRow({
  alphabet,
  onSkip,
}: {
  alphabet: AlphabetLink;
  /** Resolves false when the skip couldn't be saved. */
  onSkip: () => Promise<boolean>;
}) {
  const t = useExtracted();
  const [isPending, startTransition] = useTransition();
  const [failed, setFailed] = useState(false);

  const skip = () =>
    startTransition(async () => {
      const { data: skipped } = await safeAsync(() => untilNavigation(onSkip()));

      if (skipped === LEFT) {
        return;
      }

      setFailed(!skipped);
    });

  return (
    <div className="flex flex-col gap-2">
      <ListGroup>
        <ListRowLink href={alphabet.href}>
          <ListRowLeading>
            <ListRowIcon>
              <LanguagesIcon />
            </ListRowIcon>
          </ListRowLeading>
          <ListRowContent>
            <ListRowTitle>{alphabet.title}</ListRowTitle>
            <ListRowDescription>
              {alphabet.pending
                ? t({
                    description:
                      "Under an alphabet's or script's name, such as Hangul: opens its lessons.",
                    message: "Learn to read it",
                  })
                : t("Practice anytime")}
            </ListRowDescription>
          </ListRowContent>
        </ListRowLink>
      </ListGroup>

      {alphabet.pending && (
        <div className="flex flex-wrap items-center gap-2">
          <Button
            busy={isPending}
            icon={<SkipForwardIcon aria-hidden="true" />}
            size="sm"
            onClick={skip}
            variant="outline"
          >
            {t("I can already read it")}
          </Button>
          {failed && <ChangeSaveError />}
        </div>
      )}
    </div>
  );
}
