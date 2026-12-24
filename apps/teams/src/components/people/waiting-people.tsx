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
      className="self-center"
      onClick={() =>
        change(() => declinePeopleAction(company, [id]), {
          refusals: { answered: t("Somebody else already answered.") },
        })
      }
      variant="outline"
    >
      {t({ description: "Turns down somebody who asked to join.", message: "Not ours" })}
    </Button>
  );
}

/** One yes for everybody left on the list. */
export function WaitingPeople({ company, people }: { company: string; people: Person[] }) {
  const t = useExtracted();
  const formatDate = useFormatMomentDate();
  const { change, pending } = useChange();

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
            <Decline company={company} person={person} />
          </ListRow>
        ))}
      </ListGroup>
      <BottomBar>
        <BottomBarActions>
          <EnterButton
            busy={pending}
            onClick={() =>
              change(
                () =>
                  approvePeopleAction(
                    company,
                    people.map(({ id }) => id),
                  ),
                {
                  onReady: (answer) =>
                    showSuccessToast(
                      answer.needsPlan > 0
                        ? t("They get in once your plan starts")
                        : t("{count, plural, one {# person is in} other {# people are in}}", {
                            count: answer.in,
                          }),
                    ),
                  refusals: { answered: t("Somebody else already answered.") },
                },
              )
            }
          >
            {t("{count, plural, one {Let them in} other {Let all # in}}", { count: people.length })}
          </EnterButton>
        </BottomBarActions>
      </BottomBar>
    </>
  );
}
