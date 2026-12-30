"use client";

import { FoldChevron } from "@zoonk/ui/components/collapsible";
import { useExtracted } from "next-intl";
import { ListRowButton, ListRowContent, ListRowTitle } from "../_components/list-group";
import { MARK_CLASS, ROW_CLASS, Step } from "./stage-list";
import { Line } from "./stage-marks";

/**
 * The stages far ahead, as the road's dots draw them. Their number stays out: it would say how much
 * is left, never how far the learner has come.
 */
export function StageListFold({ isOpen, onToggle }: { isOpen: boolean; onToggle: () => void }) {
  const t = useExtracted();

  return (
    <Step data-state="far">
      <ListRowButton
        aria-expanded={isOpen}
        chevron={false}
        className={ROW_CLASS}
        onClick={onToggle}
      >
        <span aria-hidden="true" className={MARK_CLASS}>
          <Line look="ahead" />
          <span
            className="bg-background *:bg-foreground/20 relative grid justify-items-center gap-1.5 py-2 *:rounded-full"
            data-slot="list-row-leading"
          >
            <span className="size-1" />
            <span className="size-1" />
            <span className="size-1" />
          </span>
        </span>
        <ListRowContent>
          <ListRowTitle className="text-muted-foreground">
            {t({
              description:
                "A row on the list of a plan's numbered stages: shows and hides the ones far ahead.",
              message: "More stages",
            })}
          </ListRowTitle>
        </ListRowContent>
        <FoldChevron />
      </ListRowButton>
    </Step>
  );
}
