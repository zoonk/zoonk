"use client";

import { getStudentPath } from "@/lib/school-paths";
import { useChange } from "@/lib/use-change";
import { ListGroup, ListRow, ListRowContent } from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { LearnLink } from "@zoonk/learn/learn-link";
import { Button } from "@zoonk/ui/components/button";
import { CircleIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useOptimistic } from "react";
import { tickTalkAction } from "../attention/talk-actions";

export type MyStep = { className: string; name: string; personId: string; step: string };

/** What the school's weekly talk left with this person, each with the circle that says it's done. */
export function MySteps({ steps }: { steps: readonly MyStep[] }) {
  const t = useExtracted();
  const { change, pending } = useChange();
  const [ticked, tick] = useOptimistic<string | null>(null);
  const left = steps.filter(({ personId }) => personId !== ticked);

  return (
    left.length > 0 && (
      <PageSection>
        <PageSectionTitle>
          {t({
            description: "Steps about a student that the school's team left with this adult.",
            message: "Yours to do",
          })}
        </PageSectionTitle>
        <ListGroup>
          {left.map(({ className, name, personId, step }) => (
            <ListRow className="items-center" key={personId}>
              <ListRowContent>
                <span className="text-base font-medium wrap-anywhere">{step}</span>
                <LearnLink
                  className="text-muted-foreground text-sm wrap-anywhere"
                  href={getStudentPath(personId)}
                >
                  {`${name} · ${className}`}
                </LearnLink>
              </ListRowContent>
              <Button
                aria-label={t({
                  description: "[button] A step about a student was done. {name} is the student.",
                  message: "Done, {name}",
                  values: { name },
                })}
                disabled={pending}
                icon={<CircleIcon aria-hidden="true" className="text-input size-6" />}
                onClick={() =>
                  change(() => tickTalkAction({ isDone: true, personId }), {
                    show: () => tick(personId),
                  })
                }
                size="icon-bar"
                variant="ghost"
              />
            </ListRow>
          ))}
        </ListGroup>
      </PageSection>
    )
  );
}
