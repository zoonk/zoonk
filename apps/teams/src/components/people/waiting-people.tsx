"use client";

import { EmptyPlace } from "@/components/app/empty-place";
import { usePlanSheet } from "@/components/billing/plan-sheet-context";
import { useChange } from "@/components/use-change";
import { approvePeopleAction, declinePeopleAction } from "@/lib/actions/company-actions";
import { type Offer } from "@/lib/billing";
import { type listWaitingPeople } from "@zoonk/core/teams/joining/answer-people";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import {
  ListGroup,
  ListRow,
  ListRowBody,
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { useFormatMomentDate } from "@zoonk/learn/_utils/iso-date";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { UserCheckIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type z } from "zod";
import { PlanWaitsRow } from "./plan-waits-row";

type WaitingPerson = z.output<typeof listWaitingPeople.output>[number];

function Decline({ company, person: { id, name } }: { company: string; person: WaitingPerson }) {
  const t = useExtracted();
  const { change, pending } = useChange();

  return (
    <Button
      aria-label={t({
        description:
          "Names the button “Not ours”, which turns down somebody who asked to join. {name} is that person.",
        message: "Not ours: {name}",
        values: { name },
      })}
      busy={pending}
      className="text-muted-foreground"
      onClick={() =>
        change(() => declinePeopleAction(company, [id]), {
          refusals: { answered: t("Somebody else already answered.") },
        })
      }
      variant="ghost"
    >
      {t({ description: "Turns down somebody who asked to join.", message: "Not ours" })}
    </Button>
  );
}

function useLetIn(company: string) {
  const t = useExtracted();
  const { change, pending } = useChange();
  const openPlan = usePlanSheet();

  const letIn = (personIds: string[]) =>
    change(() => approvePeopleAction(company, personIds), {
      onReady: (answer) => {
        if (answer.needsPlan === 0) {
          showSuccessToast(
            t("{count, plural, one {# person is in} other {# people are in}}", {
              count: answer.in,
            }),
          );
        } else {
          void openPlan().then((isOpen) => {
            if (!isOpen) {
              showSuccessToast(t("They get in once your plan starts"));
            }
          });
        }
      },
      refusals: { answered: t("Somebody else already answered.") },
    });

  return { letIn, pending };
}

function LetIn({ company, person: { id, name } }: { company: string; person: WaitingPerson }) {
  const t = useExtracted();
  const { letIn, pending } = useLetIn(company);

  return (
    <Button
      aria-label={t({
        description: "Names the button “Let in”. {name} is somebody who asked to join.",
        message: "Let in {name}",
        values: { name },
      })}
      busy={pending}
      onClick={() => letIn([id])}
      variant="outline"
    >
      {t({ description: "A button. Says yes to somebody who asked to join.", message: "Let in" })}
    </Button>
  );
}

function WaitingRow(props: { company: string; person: WaitingPerson }) {
  const formatDate = useFormatMomentDate();
  const { askedAt, email, group, name } = props.person;

  return (
    <ListRow>
      <ListRowLeading>
        <PersonAvatar person={props.person} />
      </ListRowLeading>
      <ListRowBody>
        <ListRowContent>
          <ListRowTitle>{name}</ListRowTitle>
          <ListRowDescription className="wrap-anywhere">
            {[email, group, formatDate(askedAt)].filter(Boolean).join(", ")}
          </ListRowDescription>
        </ListRowContent>
        <span className="ms-auto flex flex-wrap items-center justify-end gap-1">
          <Decline {...props} />
          <LetIn {...props} />
        </span>
      </ListRowBody>
    </ListRow>
  );
}

export function WaitingPeople({
  company,
  offer,
  people,
}: {
  company: string;
  /** For whoever runs it, who can start the plan that lets them in. */
  offer: Offer | null;
  people: WaitingPerson[];
}) {
  const t = useExtracted();
  const { letIn, pending } = useLetIn(company);

  const waitsForPlan = offer && offer.waiting > 0 && (
    <PlanWaitsRow company={company} offer={offer} />
  );

  if (people.length === 0) {
    return waitsForPlan || <EmptyPlace icon={UserCheckIcon} title={t("Nobody is waiting")} />;
  }

  return (
    <>
      {waitsForPlan}
      <ListGroup>
        {people.map((person) => (
          <WaitingRow company={company} key={person.id} person={person} />
        ))}
      </ListGroup>
      {people.length > 1 && (
        <BottomBar>
          <BottomBarActions>
            <EnterButton busy={pending} onClick={() => letIn(people.map(({ id }) => id))}>
              {t("{count, plural, =2 {Let both in} other {Let all # in}}", {
                count: people.length,
              })}
            </EnterButton>
          </BottomBarActions>
        </BottomBar>
      )}
    </>
  );
}
