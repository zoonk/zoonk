"use client";

import { getStudentPath } from "@/lib/school-paths";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { LearnLink } from "@zoonk/learn/learn-link";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Button } from "@zoonk/ui/components/button";
import { FactSegments } from "@zoonk/ui/components/fact-segments";
import { CircleIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useOptimistic } from "react";
import { tickTalkAction } from "../attention/talk-actions";
import { useTalkChange } from "../attention/use-talk-change";

export type MyStep = { className: string; name: string; personId: string; step: string };

/** The team may have left two steps about one student. */
const toKey = ({ personId, step }: MyStep) => `${personId}:${step}`;

/** What was agreed, over the student it's about. */
function StepWords({ className, name, personId, step }: MyStep) {
  return (
    <ListRowContent>
      <ListRowTitle className="wrap-anywhere">{step}</ListRowTitle>
      <LearnLink className="hit-area relative" href={getStudentPath(personId)}>
        <ListRowDescription className="wrap-anywhere">
          <FactSegments facts={[name, className]} />
        </ListRowDescription>
      </LearnLink>
    </ListRowContent>
  );
}

/** What the school's weekly talk left with this person, each with the circle that says it's done. */
export function MySteps({ steps }: { steps: readonly MyStep[] }) {
  const t = useExtracted();
  const router = useRouter();
  const { change, pending } = useTalkChange(router.refresh);
  const [ticked, tick] = useOptimistic<string | null>(null);
  const left = steps.filter((one) => toKey(one) !== ticked);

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
          {left.map((one) => {
            const { name, personId, step } = one;

            return (
              <ListRow className="items-center" key={toKey(one)}>
                <StepWords {...one} />
                <Button
                  aria-label={t({
                    description: "[button] A step about a student was done. {name} is the student.",
                    message: "Done, {name}",
                    values: { name },
                  })}
                  disabled={pending}
                  edge="end"
                  icon={<CircleIcon aria-hidden="true" className="text-input size-6" />}
                  onClick={() =>
                    change(() => tickTalkAction({ isDone: true, nextStep: step, personId }), {
                      show: () => tick(toKey(one)),
                    })
                  }
                  size="icon-bar"
                  variant="ghost"
                />
              </ListRow>
            );
          })}
        </ListGroup>
      </PageSection>
    )
  );
}
