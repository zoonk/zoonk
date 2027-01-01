"use client";

import { getAbsenceStoryPath } from "@/lib/absence-paths";
import { getPersonPartPath } from "@/lib/person-paths";
import { getStudentPath } from "@/lib/school-paths";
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
import { FoundBar } from "./found-bar";
import { MarkedHere } from "./marked-here";
import { useFoundWords } from "./say-where";
import { useAwayWords } from "./use-away-words";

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

  const { absenceId, day, firstName, heard, here, name, personId, phones, state } = absence;

  const sayAway = useAwayWords({ timeZone, today });
  const found = useFoundWords(firstName);
  const [missedFrom, setMissedFrom] = useState<number | null>(null);

  const isAlarm = state === "alarm";
  const isPast = day < today;

  const leave = () => router.push("/today");

  return (
    <PlaceChildPage
      back={{ href: "/today", label: t("Today") }}
      bar={mayAnswer && (isAlarm || !isPast) && <FoundBar absence={absence} onClosed={leave} />}
      className="gap-8"
      header={
        isAlarm ? (
          <h1 className="sr-only">{name}</h1>
        ) : (
          <ThingHead
            art={<ChildFace absence={absence} size="100%" />}
            line={sayAway(absence)}
            title={
              <LearnLink
                className="hit-area relative hover:underline"
                href={getStudentPath(personId)}
              >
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
    </PlaceChildPage>
  );
}
