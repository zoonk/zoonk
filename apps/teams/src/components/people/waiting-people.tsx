"use client";

import { EmptyPlace } from "@/components/app/empty-place";
import { useChange } from "@/components/use-change";
import { approvePeopleAction, declinePeopleAction } from "@/lib/actions/company-actions";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import {
  ListGroup,
  ListRow,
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

type Person = { askedAt: Date; group: string | null; id: string; name: string };

function Decline({ company, person: { id, name } }: { company: string; person: Person }) {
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

/** Lets people in, one or all of them, and says how it went. */
function useLetIn(company: string) {
  const t = useExtracted();
  const { change, pending } = useChange();

  const letIn = (personIds: string[]) =>
    change(() => approvePeopleAction(company, personIds), {
      onReady: (answer) =>
        showSuccessToast(
          answer.needsPlan > 0
            ? t("They get in once your plan starts")
            : t("{count, plural, one {# person is in} other {# people are in}}", {
                count: answer.in,
              }),
        ),
      refusals: { answered: t("Somebody else already answered.") },
    });

  return { letIn, pending };
}

function LetIn({ company, person: { id, name } }: { company: string; person: Person }) {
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
      {t({ description: "[button] Says yes to somebody who asked to join.", message: "Let in" })}
    </Button>
  );
}

/** A yes or a no for each, and one yes for everybody when there are several. */
export function WaitingPeople({ company, people }: { company: string; people: Person[] }) {
  const t = useExtracted();
  const formatDate = useFormatMomentDate();
  const { letIn, pending } = useLetIn(company);

  if (people.length === 0) {
    return <EmptyPlace icon={UserCheckIcon} title={t("Nobody is waiting")} />;
  }

  return (
    <>
      <ListGroup>
        {people.map((person) => (
          <ListRow key={person.id}>
            <ListRowLeading>
              <PersonAvatar person={person} size="default" />
            </ListRowLeading>
            <ListRowContent>
              <ListRowTitle>{person.name}</ListRowTitle>
              <ListRowDescription>
                {[person.group, formatDate(person.askedAt)].filter(Boolean).join(", ")}
              </ListRowDescription>
            </ListRowContent>
            <span className="flex shrink-0 items-center gap-1 self-center">
              <Decline company={company} person={person} />
              <LetIn company={company} person={person} />
            </span>
          </ListRow>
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
