"use client";

import { LayersIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import {
  ListGroup,
  ListRowBody,
  ListRowButton,
  ListRowContent,
  ListRowIcon,
  ListRowLeading,
  ListRowTitle,
  ListRowTrailing,
} from "../_components/list-group";
import { countBaseLessons } from "./base-choices";
import { PlanBasesSheet, useBasesSheet } from "./plan-bases-sheet";
import { useLessonCount, usePlanBases } from "./use-bases-texts";

export function PlanBases() {
  const t = useExtracted();
  const bases = usePlanBases();
  const lessonCount = useLessonCount();
  const sheet = useBasesSheet();

  if (!bases) {
    return null;
  }

  return (
    <ListGroup data-slot="plan-bases">
      <ListRowButton aria-haspopup="dialog" onClick={sheet.show}>
        <ListRowLeading>
          <ListRowIcon>
            <LayersIcon />
          </ListRowIcon>
        </ListRowLeading>
        <ListRowBody>
          <ListRowContent>
            <ListRowTitle>{t("Prerequisites")}</ListRowTitle>
          </ListRowContent>
          <ListRowTrailing className="font-sans">
            {lessonCount(countBaseLessons(bases.items, (base) => base.choice))}
          </ListRowTrailing>
        </ListRowBody>
      </ListRowButton>
      <PlanBasesSheet bases={bases} onOpenChange={sheet.setOpen} open={sheet.open} />
    </ListGroup>
  );
}
