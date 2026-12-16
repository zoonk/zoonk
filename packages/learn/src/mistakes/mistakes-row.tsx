"use client";

import { type MistakeAvailability } from "@zoonk/core/mistakes/contract";
import { NotebookPenIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import {
  ListRowBody,
  ListRowContent,
  ListRowIcon,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "../_components/list-group";

export function MistakesRow({
  availability,
  href,
}: {
  availability: Pick<MistakeAvailability, "ready">;
  href: string;
}) {
  const t = useExtracted();
  const { ready } = availability;

  return (
    <ListRowLink href={href}>
      <ListRowLeading>
        <ListRowIcon>
          <NotebookPenIcon />
        </ListRowIcon>
      </ListRowLeading>
      <ListRowBody>
        <ListRowContent>
          <ListRowTitle>{t("Mistakes notebook")}</ListRowTitle>
        </ListRowContent>
        {ready > 0 && (
          <ListRowTrailing>
            <span aria-hidden="true">{ready}</span>
            <span className="sr-only">
              {t(
                "{count, plural, =0 {# ready to practice} one {# ready to practice} other {# ready to practice}}",
                { count: ready },
              )}
            </span>
          </ListRowTrailing>
        )}
      </ListRowBody>
    </ListRowLink>
  );
}
