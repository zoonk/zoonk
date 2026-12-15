"use client";

import { type MockOptionsView } from "@zoonk/core/exams/mocks/mock-contract";
import { TimerIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { DETAIL_PRIMARY_CLASS } from "../_components/detail-page";
import { EnterLink } from "../_components/enter-button";
import {
  ListRowContent,
  ListRowIcon,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
} from "../_components/list-group";
import { type MockEntryHrefs, getMockEntryTarget } from "./mock-entry-target";

export { getMockEntryTarget } from "./mock-entry-target";

export function useMockEntryDescription({ bySubject }: { bySubject: boolean }): string {
  const t = useExtracted();

  return bySubject ? t("The full exam or one subject") : t("The full exam");
}

function useMockEntryLabel() {
  const t = useExtracted();

  return (resume: boolean) =>
    resume
      ? t({
          description:
            'An action, like "Take a mock exam" beside it: goes back into the mock exam already started.',
          message: "Continue your mock exam",
        })
      : t("Take a mock exam");
}

export function MockEntryRow({ hrefs, view }: { hrefs: MockEntryHrefs; view: MockOptionsView }) {
  const label = useMockEntryLabel();
  const target = getMockEntryTarget({ hrefs, view });

  if (!target) {
    return null;
  }

  return (
    <ListRowLink href={target.href}>
      <ListRowLeading>
        <ListRowIcon>
          <TimerIcon />
        </ListRowIcon>
      </ListRowLeading>
      <ListRowContent>
        <ListRowTitle>{label(target.resume)}</ListRowTitle>
      </ListRowContent>
    </ListRowLink>
  );
}

/** `runningId`: a mock the plan started, which the exam page lists and the chooser's view doesn't. */
export function MockEntryButton({
  hrefs,
  runningId,
  view,
}: {
  hrefs: MockEntryHrefs;
  runningId?: string | null;
  view: MockOptionsView;
}) {
  const label = useMockEntryLabel();
  const target = getMockEntryTarget({ hrefs, runningId, view });

  if (!target) {
    return null;
  }

  return (
    <EnterLink className={DETAIL_PRIMARY_CLASS} href={target.href} size="lg">
      {label(target.resume)}
    </EnterLink>
  );
}
