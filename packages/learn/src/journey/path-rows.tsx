"use client";

import { RotateCcwIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowIcon,
  ListRowLeading,
  ListRowTitle,
} from "../_components/list-group";
import { PageSection, PageSectionHeader, PageSectionTitle } from "../_components/page";
import { usePlanScreen } from "../plan/plan-context";

const PENDING_REDOS_TITLE_ID = "plan-redos-title";

export function PendingRedoSection() {
  const t = useExtracted();
  const { plan } = usePlanScreen();

  if (plan.pendingRedos.length === 0) {
    return null;
  }

  return (
    <PageSection aria-labelledby={PENDING_REDOS_TITLE_ID}>
      <PageSectionHeader>
        <PageSectionTitle id={PENDING_REDOS_TITLE_ID}>{t("Lessons to redo")}</PageSectionTitle>
      </PageSectionHeader>

      <ListGroup>
        {plan.pendingRedos.map((redo) => (
          <ListRow key={redo.id}>
            <ListRowLeading>
              <ListRowIcon>
                <RotateCcwIcon />
              </ListRowIcon>
            </ListRowLeading>
            <ListRowContent>
              <ListRowTitle>{redo.lessonTitle}</ListRowTitle>
            </ListRowContent>
          </ListRow>
        ))}
      </ListGroup>
    </PageSection>
  );
}
