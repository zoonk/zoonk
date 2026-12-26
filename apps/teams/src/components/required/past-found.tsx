"use client";

import { YesNo } from "@/components/steps/list-parts";
import { useStayOnEscape } from "@/components/steps/use-stay-on-escape";
import { useChange } from "@/components/use-change";
import {
  addPastTrainingAction,
  keepPastListAction,
  startStrangersAction,
  undoPastTrainingAction,
} from "@/lib/actions/required-actions";
import { getCompanyPath } from "@/lib/company-paths";
import { PAST_PARAM, getRequiredPath } from "@/lib/required-paths";
import { type readPastTraining } from "@zoonk/core/teams/proof/past-training";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { useExtracted } from "next-intl";
import { type z } from "zod";
import { DayField, KindRow, Takers } from "./past-kind";
import { LeftOut } from "./past-left-out";
import { LEFT_OUT, usePastChoices } from "./use-past-choices";

type List = z.output<typeof readPastTraining.output>;

function AddedBar({ company, list }: { company: string; list: List }) {
  const t = useExtracted();
  const router = useRouter();
  const { change, pending } = useChange();

  return (
    list.canUndo && (
      <div>
        <Button
          busy={pending}
          onClick={() =>
            change(() => undoPastTrainingAction({ company, input: { listId: list.id } }), {
              onReady: () => router.push(getRequiredPath(company)),
              refusals: {
                tooLate: t({
                  description: "A list of past training can be taken back for 30 days only.",
                  message: "It’s been over 30 days, so these records stay.",
                }),
              },
            })
          }
          size="lg"
          variant="outline"
        >
          {t({
            description: "A button. Takes back a whole list of past training that was added.",
            message: "Take this list back",
          })}
        </Button>
      </div>
    )
  );
}

/** Whoever the company doesn't have yet, added like anybody else and with what they add to the bill. */
function useStrangers({ company, id }: { company: string; id: string }) {
  const router = useRouter();
  const { change, pending } = useChange();

  return {
    addPeople: () =>
      change(() => startStrangersAction({ company, input: { listId: id } }), {
        onReady: ({ id: listId }) =>
          router.push(`${getCompanyPath(company, `/people/add/${listId}`)}?${PAST_PARAM}=${id}`),
      }),
    pending,
  };
}

function KeepButton({ company, list: { id, isKept } }: { company: string; list: List }) {
  const t = useExtracted();
  const router = useRouter();
  const { change, pending } = useChange();

  return (
    <Button
      busy={pending}
      onClick={() =>
        change(() => keepPastListAction({ company, input: { isKept: !isKept, listId: id } }), {
          onReady: () => {
            showSuccessToast(
              isKept
                ? t("Deleted")
                : t({
                    description:
                      "A list of past training was just kept, whose people aren't in the company yet.",
                    message: "Kept. Open it again once they’re here.",
                  }),
            );

            router.push(getRequiredPath(company, "/past"));
          },
        })
      }
      size="lg"
      variant="outline"
    >
      {isKept
        ? t("Delete this list")
        : t({
            description:
              "A button. Keeps old training records by name until their people are in the company.",
            message: "Keep them for later",
          })}
    </Button>
  );
}

export function PastFound({ company, list }: { company: string; list: List }) {
  const t = useExtracted();
  const router = useRouter();
  const { change, pending } = useChange();
  const choices = usePastChoices(list);
  const { doubts, isAdded, kinds, strangers, trainings } = list;
  const { addPeople, pending: isOpening } = useStrangers({ company, id: list.id });
  const isNobodyHere = kinds.length === 0 && strangers.length > 0;

  const addPeopleWords = t({
    description:
      "A button. Adds the people named on a list of old training to the company, which opens the page that says what they add to its bill.",
    message: "{count, plural, one {Add # person} other {Add # people}}",
    values: { count: strangers.length },
  });

  useStayOnEscape(!isAdded);

  const add = () =>
    change(() => addPastTrainingAction({ company, input: choices.input }), {
      onReady: ({ added }) => {
        showSuccessToast(
          t({
            description:
              "Records of training from before Zoonk were just added to a company's own.",
            message: "{count, plural, one {# record added} other {# records added}}",
            values: { count: added },
          }),
        );

        router.push(getRequiredPath(company));
      },
      refusals: {
        alreadyAdded: t("Somebody added this list a moment ago."),
        notYet: t({
          description: "Somebody recorded a training with a day in the future.",
          message: "That day hasn’t come yet.",
        }),
      },
    });

  return (
    <>
      {kinds.length > 0 && (
        <PageSection>
          <PageSectionTitle>
            {t({
              description:
                "Over trainings people took before, each beside the course it counts for.",
              message: "Where each one goes",
            })}
          </PageSectionTitle>
          <ListGroup>
            {kinds.map((kind) => {
              const { key } = kind;
              const { day, place, takers, withoutDay } = choices.readKind(kind);

              if (takers.length === 0) {
                return null;
              }

              return (
                <KindRow
                  isAdded={isAdded}
                  key={key}
                  kind={kind}
                  onPick={(picked) => choices.pickPlace(key, picked)}
                  place={place}
                  trainings={trainings}
                >
                  <Takers
                    day={day}
                    isAdded={isAdded}
                    onChange={choices.takeOut}
                    out={choices.out}
                    takers={takers}
                  />
                  {withoutDay > 0 && place !== LEFT_OUT && !isAdded && (
                    <DayField
                      count={withoutDay}
                      onChange={(picked) => choices.pickDay(key, picked)}
                      today={list.today}
                      value={day}
                    />
                  )}
                </KindRow>
              );
            })}
          </ListGroup>
        </PageSection>
      )}
      {doubts.length > 0 && !isAdded && (
        <PageSection>
          <PageSectionTitle>
            {t(
              "{count, plural, one {Is this the same person?} other {Are these the same person?}}",
              { count: doubts.length },
            )}
          </PageSectionTitle>
          <ListGroup>
            {doubts.map(({ id: doubt, listed, person }) => (
              <ListRow key={doubt}>
                <ListRowContent>
                  <ListRowTitle>{person.name}</ListRowTitle>
                  <ListRowDescription>
                    {t({
                      description:
                        "Under somebody's name: how a list writes the person who may be them.",
                      message: "{name}, on the list",
                      values: { name: listed },
                    })}
                  </ListRowDescription>
                </ListRowContent>
                <YesNo
                  isYes={choices.answers[doubt] ?? null}
                  label={`${person.name}, ${listed}`}
                  onChange={(isSame) => choices.answer(doubt, isSame)}
                />
              </ListRow>
            ))}
          </ListGroup>
        </PageSection>
      )}
      <LeftOut {...list}>
        {!isAdded && !isNobodyHere && (
          <Button busy={isOpening} onClick={addPeople} size="sm" variant="outline">
            {addPeopleWords}
          </Button>
        )}
      </LeftOut>
      {isAdded ? (
        <AddedBar company={company} list={list} />
      ) : (
        <BottomBar>
          <BottomBarActions>
            {(isNobodyHere || list.isKept) && <KeepButton company={company} list={list} />}
            {isNobodyHere ? (
              <EnterButton busy={isOpening} onClick={addPeople}>
                {addPeopleWords}
              </EnterButton>
            ) : (
              <EnterButton busy={pending} disabled={!choices.canAdd} onClick={add}>
                {t({
                  description:
                    "A button. Adds trainings people took before to the company's records.",
                  message: "Add them",
                })}
              </EnterButton>
            )}
          </BottomBarActions>
        </BottomBar>
      )}
    </>
  );
}
