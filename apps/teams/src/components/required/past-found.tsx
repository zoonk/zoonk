"use client";

import { Count, YesNo } from "@/components/steps/list-parts";
import { useChange } from "@/components/use-change";
import { addPastTrainingAction, undoPastTrainingAction } from "@/lib/actions/required-actions";
import { getRequiredPath } from "@/lib/required-paths";
import { type readPastTraining } from "@zoonk/core/teams/proof/past-training";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { EnterButton } from "@zoonk/ui/components/enter-button";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type z } from "zod";

type List = z.output<typeof readPastTraining.output>;
type Kind = List["kinds"][number];

/** What a row's choice holds beside a training's id. */
const ITS_OWN_NAME = "own";
const LEFT_OUT = "out";

/** Where one kind of training on the list goes, until somebody says otherwise. */
function getFirstPlace({ suggestedId }: Kind): string {
  return suggestedId ?? ITS_OWN_NAME;
}

function KindRow({
  isAdded,
  kind,
  onPick,
  place,
  trainings,
}: {
  isAdded: boolean;
  kind: Kind;
  onPick: (place: string) => void;
  place: string;
  trainings: List["trainings"];
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const { people, title, until } = kind;

  const name =
    title ??
    t({
      description: "Stands for a training on a list with no name.",
      message: "Training with no name",
    });

  const facts = [
    t("{count, plural, one {# person} other {# people}}", { count: people }),
    until &&
      t({
        description: "Beside training people took before: the last day any of it is good.",
        message: "good until {day}",
        values: { day: formatIsoDate({ isoDate: until, locale, today: until, year: "always" }) },
      }),
  ];

  return (
    <ListRow className="flex-wrap items-center gap-y-0 max-sm:pb-3">
      <ListRowContent className="basis-56">
        <ListRowTitle>{name}</ListRowTitle>
        <ListRowDescription>{facts.filter(Boolean).join(", ")}</ListRowDescription>
      </ListRowContent>
      <NativeSelect
        aria-label={t({
          description: "Names a choice: which course a training on a list counts for.",
          message: "{name} counts for",
          values: { name },
        })}
        className="w-full sm:w-72"
        disabled={isAdded}
        onChange={(event) => onPick(event.target.value)}
        value={place}
      >
        {trainings.map((training) => (
          <NativeSelectOption key={training.id} value={training.id}>
            {training.title}
          </NativeSelectOption>
        ))}
        <NativeSelectOption value={ITS_OWN_NAME}>
          {t({
            description:
              "A choice for a training on a list that no course of the company answers: it's kept as a record by its own name.",
            message: "Keep it by its own name",
          })}
        </NativeSelectOption>
        <NativeSelectOption value={LEFT_OUT}>
          {t({
            description: "A choice for a training on a list: it isn't added.",
            message: "Leave it out",
          })}
        </NativeSelectOption>
      </NativeSelect>
    </ListRow>
  );
}

/** What was left out and why, so nobody thinks a line was lost. */
function LeftOut({ strangers, withoutDay }: Pick<List, "strangers" | "withoutDay">) {
  const t = useExtracted();

  const lines = [
    strangers > 0 &&
      t({
        description: "Under a list of past training: lines about people who don't work there.",
        message:
          "{count, plural, one {# line is about somebody who isn’t in your company here.} other {# lines are about people who aren’t in your company here.}}",
        values: { count: strangers },
      }),
    withoutDay > 0 &&
      t({
        description: "Under a list of past training: lines with no date.",
        message: "{count, plural, one {# line has no date.} other {# lines have no date.}}",
        values: { count: withoutDay },
      }),
  ].filter((line) => line !== false);

  return lines.length > 0 ? (
    <p className="text-muted-foreground max-w-prose text-sm">
      {t({
        description: "Before why some lines of a list weren't used.",
        message: "Left out: {why}",
        values: { why: lines.join(" ") },
      })}
    </p>
  ) : null;
}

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
            description: "[button] Takes back a whole list of past training that was added.",
            message: "Take this list back",
          })}
        </Button>
      </div>
    )
  );
}

/** A company never starts at zero. Where each training goes, and only the doubts about who's who. */
export function PastFound({ company, list }: { company: string; list: List }) {
  const t = useExtracted();
  const router = useRouter();
  const { change, pending } = useChange();
  const [answers, setAnswers] = useState<Record<string, boolean>>({});
  const { doubts, fileName, id, isAdded, kinds, people, trainings } = list;

  const [places, setPlaces] = useState<Record<string, string>>(() =>
    Object.fromEntries(kinds.map((kind) => [kind.key, getFirstPlace(kind)])),
  );

  const picked = Object.entries(places).filter(([, place]) => place !== LEFT_OUT);

  const add = () =>
    change(
      () =>
        addPastTrainingAction({
          company,
          input: {
            answers,
            listId: id,
            places: Object.fromEntries(
              picked.map(([key, place]) => [key, place === ITS_OWN_NAME ? null : place]),
            ),
          },
        }),
      {
        onReady: () => router.push(getRequiredPath(company)),
        refusals: { alreadyAdded: t("Somebody added this list a moment ago.") },
      },
    );

  const taken = kinds.reduce((sum, kind) => sum + kind.people, 0);

  return (
    <>
      <div className="grid grid-cols-3 gap-6">
        <Count count={taken}>
          {t({
            description: "Under a number of trainings people took.",
            message: "{count, plural, one {training} other {trainings}}",
            values: { count: taken },
          })}
        </Count>
        <Count count={people}>
          {t("{count, plural, one {person} other {people}}", { count: people })}
        </Count>
      </div>
      <PageSection>
        <PageSectionTitle>
          {t({
            description: "Over trainings people took before, each beside the course it counts for.",
            message: "Where each one goes",
          })}
        </PageSectionTitle>
        {fileName && <p className="text-muted-foreground text-sm">{fileName}</p>}
        <ListGroup>
          {kinds.map((kind) => (
            <KindRow
              isAdded={isAdded}
              key={kind.key}
              kind={kind}
              onPick={(place) => setPlaces({ ...places, [kind.key]: place })}
              place={places[kind.key] ?? LEFT_OUT}
              trainings={trainings}
            />
          ))}
        </ListGroup>
      </PageSection>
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
                  isYes={answers[doubt] ?? false}
                  label={`${person.name}, ${listed}`}
                  no={t("No")}
                  onChange={(isSame) => setAnswers({ ...answers, [doubt]: isSame })}
                  yes={t("Yes")}
                />
              </ListRow>
            ))}
          </ListGroup>
        </PageSection>
      )}
      <LeftOut {...list} />
      {isAdded ? (
        <AddedBar company={company} list={list} />
      ) : (
        <BottomBar>
          <BottomBarActions>
            <EnterButton busy={pending} disabled={picked.length === 0} onClick={add} size="xl">
              {t({
                description: "[button] Adds trainings people took before to the company's records.",
                message: "Add them",
              })}
            </EnterButton>
          </BottomBarActions>
        </BottomBar>
      )}
    </>
  );
}
