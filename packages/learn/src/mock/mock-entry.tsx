"use client";

import { type MockOptionsView } from "@zoonk/core/exams/mocks/mock-contract";
import { TimerIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { DETAIL_PRIMARY_CLASS } from "../_components/detail-page";
import { EnterLink } from "../_components/enter-button";
import {
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
} from "../_components/list-group";
import { type MockEntryHrefs, getMockEntryTarget } from "./mock-entry-target";

export { getMockEntryTarget } from "./mock-entry-target";

export function useMockEntryDescription({ bySubject }: { bySubject: boolean }): string {
  const t = useExtracted();

  return bySubject
    ? t("The full exam, half of it or one subject")
    : t("The full exam or half of it");
}

export function MockEntryRow({ hrefs, view }: { hrefs: MockEntryHrefs; view: MockOptionsView }) {
  const t = useExtracted();
  const target = getMockEntryTarget({ hrefs, view });

  const description = useMockEntryDescription({
    bySubject: view.options.some((option) => option.kind === "area"),
  });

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
        <ListRowTitle>
          {target.resume
            ? t({
                description:
                  'An action, like "Take a mock exam" beside it: goes back into the mock exam already started.',
                message: "Continue your mock exam",
              })
            : t("Take a mock exam")}
        </ListRowTitle>
        {!target.resume && <ListRowDescription>{description}</ListRowDescription>}
      </ListRowContent>
    </ListRowLink>
  );
}

/**
 * `runningId`: a mock the plan started, which the exam page lists and the chooser's view doesn't.
 * `extra`: the plan already has a mock coming, which this one doesn't replace.
 */
export function MockEntryButton({
  extra = false,
  hrefs,
  runningId,
  view,
}: {
  extra?: boolean;
  hrefs: MockEntryHrefs;
  runningId?: string | null;
  view: MockOptionsView;
}) {
  const t = useExtracted();
  const target = getMockEntryTarget({ hrefs, runningId, view });

  if (!target) {
    return null;
  }

  const startLabel = extra
    ? t({
        description:
          "Opens the mock exam chooser, from the exam page, when the plan already has a mock exam coming.",
        message: "Take an extra mock",
      })
    : t("Take a mock exam");

  return (
    <EnterLink className={DETAIL_PRIMARY_CLASS} href={target.href} size="lg">
      {target.resume ? t("Continue") : startLabel}
    </EnterLink>
  );
}
