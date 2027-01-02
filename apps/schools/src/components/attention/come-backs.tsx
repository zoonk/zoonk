"use client";

import { showNearDay } from "@/lib/school-clock";
import { useChange } from "@/lib/use-change";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionHeader, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Button } from "@zoonk/ui/components/button";
import { XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { ComeBackButton } from "./come-back";
import { endTalkAction } from "./talk-actions";

/** What whoever is reading left to do about this student, each with its day. Nobody else sees them. */
export function ComeBacks({
  steps,
  student,
  today,
}: {
  steps: readonly { day: string; step: string }[];
  student: { id: string; name: string };
  today: string;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const { change, pending } = useChange();

  return (
    <PageSection>
      <PageSectionHeader>
        <PageSectionTitle>
          {t({
            description: "What somebody at a school left to do about a student on a later day.",
            message: "Reminders",
          })}
        </PageSectionTitle>
        <ComeBackButton student={student} today={today} />
      </PageSectionHeader>
      {steps.length > 0 && (
        <ListGroup>
          {steps.map(({ day, step }) => (
            <ListRow className="items-center" key={`${day}-${step}`}>
              <ListRowContent>
                <ListRowTitle>{step}</ListRowTitle>
              </ListRowContent>
              <ListRowTrailing>{showNearDay({ day, locale, today })}</ListRowTrailing>
              <Button
                aria-label={t({
                  description: "[button] Takes a reminder off a list. {step} is what it says.",
                  message: "Remove “{step}”",
                  values: { step },
                })}
                disabled={pending}
                edge="end"
                icon={<XIcon aria-hidden="true" />}
                onClick={() =>
                  change(() => endTalkAction({ nextStep: step, personId: student.id }))
                }
                size="icon-bar"
                variant="ghost"
              />
            </ListRow>
          ))}
        </ListGroup>
      )}
    </PageSection>
  );
}
