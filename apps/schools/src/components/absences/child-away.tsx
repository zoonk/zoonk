"use client";

import { getAbsenceStoryPath } from "@/lib/absence-paths";
import { sayWhereTheyAreAction } from "@/lib/message-actions";
import { getPersonPartPath } from "@/lib/person-paths";
import { getRollPath, getStudentPath } from "@/lib/school-paths";
import { useChange } from "@/lib/use-change";
import { type WaitingAbsence, type seeAbsences } from "@zoonk/core/schools/absences/list-absences";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { CoverFaces } from "@zoonk/learn/_components/cover-faces";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import {
  LIST_ROW_INTERACTIVE_CLASS,
  ListGroup,
  ListRowContent,
  ListRowIcon,
  ListRowIconLink,
  ListRowLeading,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { LearnLink } from "@zoonk/learn/learn-link";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { HistoryIcon, SirenIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type z } from "zod";
import { SchoolCover } from "../look/school-cover";
import { ThingHead } from "../look/thing-head";
import { Answers } from "./answers";
import { Calls } from "./calls";
import { ChildFace } from "./child-face";
import { FamilySaid } from "./family-said";
import { MarkedHere } from "./marked-here";
import { WhereFound, useFoundWords } from "./say-where";
import { useAwayWords } from "./use-away-words";
import { useCaseReasons } from "./use-case-reasons";

type Seen = Omit<z.output<typeof seeAbsences.output>, "absences">;

/** Numbers of the country's, for when nobody finds the child. They stand apart, so nobody presses one by mistake. */
function Help({ help }: { help: Seen["help"] }) {
  return help.map(({ name, phone }) => (
    <a className={LIST_ROW_INTERACTIVE_CLASS} href={`tel:${phone}`} key={phone}>
      <ListRowLeading>
        <ListRowIcon>
          <SirenIcon />
        </ListRowIcon>
      </ListRowLeading>
      <ListRowContent>
        <ListRowTitle className="whitespace-normal">{name}</ListRowTitle>
      </ListRowContent>
      <ListRowTrailing>{phone}</ListRowTrailing>
    </a>
  ));
}

function NoPhone({ childId }: { childId: string }) {
  const t = useExtracted();

  return (
    <CoverShelf>
      <SchoolCover
        actions={
          <EnterLink
            href={getPersonPartPath({ ask: "add", part: "family", personId: childId })}
            size="lg"
          >
            {t("Add an adult")}
          </EnterLink>
        }
        art={null}
        ground="needed"
        title={t("There’s no phone for this family")}
      />
    </CoverShelf>
  );
}

/** One child nobody has heard from: whom to call, what they said, and where the child is. */
export function ChildAway({
  absence,
  schoolId,
  seen,
}: {
  absence: WaitingAbsence;
  schoolId: string;
  seen: Seen;
}) {
  const t = useExtracted();
  const router = useRouter();
  const { help, mayAnswer, mayCall, mayOpenFiles, timeZone, today } = seen;

  const { absenceId, classId, day, firstName, heard, here, name, personId, phones, state, steps } =
    absence;

  const sayAway = useAwayWords({ timeZone, today });
  const found = useFoundWords(firstName);

  const { change, pending } = useChange(useCaseReasons(), {
    onRefused: { isAlarm: () => router.refresh() },
  });

  const [isFound, setIsFound] = useState(false);
  const [missedFrom, setMissedFrom] = useState<number | null>(null);

  const isAlarm = state === "alarm";
  const isPast = day < today;

  const leave = () => router.push("/today");

  const sayHere = () =>
    change(
      () =>
        sayWhereTheyAreAction({
          absenceId,
          personId,
          seen: steps,
          words: t({
            description: "Kept as where a child was who a class had marked as away.",
            message: "At school",
          }),
        }),
      {
        onDone: () => {
          // The class's attendance still says away, and the family's record follows it.
          showSuccessToast(
            t({
              description: "A child marked as away is at school after all.",
              message: "{name} is here",
              values: { name: firstName },
            }),
            classId
              ? {
                  label: t("Change attendance"),
                  onClick: () => router.push(getRollPath({ classId, day })),
                }
              : undefined,
          );

          leave();
        },
      },
    );

  const bar = mayAnswer && (isAlarm || !isPast) && (
    <BottomBar>
      <BottomBarActions>
        <Button
          busy={pending && !isFound}
          onClick={() => (isAlarm ? setIsFound(true) : sayHere())}
          size="xl"
          type="button"
          variant="outline"
        >
          {isAlarm
            ? found.action
            : t({
                description: "[button] A child marked as away is at school after all.",
                message: "{name}’s here",
                values: { name: firstName },
              })}
        </Button>
      </BottomBarActions>
    </BottomBar>
  );

  return (
    <PlaceChildPage
      back={{ href: "/today", label: t("Today") }}
      bar={bar}
      className="gap-8"
      header={
        isAlarm ? (
          <h1 className="sr-only">{name}</h1>
        ) : (
          <ThingHead
            art={<ChildFace absence={absence} size="100%" />}
            line={sayAway(absence)}
            title={
              <LearnLink className="hover:underline" href={getStudentPath(personId)}>
                {name}
              </LearnLink>
            }
          />
        )
      }
      measure="column"
    >
      {isAlarm && (
        <CoverShelf>
          <SchoolCover
            art={<CoverFaces people={[{ id: personId, name }]} />}
            ground="alarm"
            line={sayAway(absence)}
            title={found.alarm}
          />
        </CoverShelf>
      )}
      {here && <MarkedHere here={here} name={firstName} today={today} />}
      {heard.length > 0 && (
        <FamilySaid
          heard={heard}
          mayOpenFiles={mayOpenFiles}
          missedFrom={missedFrom}
          timeZone={timeZone}
          today={today}
        />
      )}
      {phones.length > 0 && <Calls absence={absence} mayAnswer={mayAnswer} timeZone={timeZone} />}
      {phones.length === 0 && mayCall && mayAnswer && <NoPhone childId={personId} />}
      {mayAnswer && (
        <Answers
          absence={absence}
          isPast={isPast}
          onClosed={leave}
          onMissed={setMissedFrom}
          seen={seen}
        />
      )}
      <ListGroup>
        <ListRowIconLink
          href={getAbsenceStoryPath({ absenceId, schoolId })}
          icon={<HistoryIcon />}
          title={t({
            description: "Opens everything done about a child who's away, in order.",
            message: "What happened so far",
          })}
        />
        {isAlarm && <Help help={help} />}
      </ListGroup>
      {isFound && (
        <WhereFound
          busy={pending}
          firstName={firstName}
          onClose={() => setIsFound(false)}
          onSay={(words) =>
            change(() => sayWhereTheyAreAction({ absenceId, personId, seen: steps, words }), {
              onDone: leave,
            })
          }
        />
      )}
    </PlaceChildPage>
  );
}
