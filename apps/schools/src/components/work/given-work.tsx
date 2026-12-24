"use client";

import { showComingDay } from "@/lib/school-clock";
import { getCheckPath, getClassWorkPath } from "@/lib/school-paths";
import { type ClassReading } from "@zoonk/core/schools/reading/see-class-reading";
import { type NamedAssignment } from "@zoonk/core/schools/work/get-class-work";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { QuietDisclosure } from "@zoonk/learn/_components/quiet-disclosure";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { BottomBar } from "@zoonk/ui/components/bottom-bar";
import { useExtracted } from "next-intl";
import { FaceStack } from "../class/face";
import { BeingTested, HardWords, UsualPace } from "../reading/class-reading";
import { RoomTally } from "../room/room-tally";
import { TextsFirst } from "../writing/text-first";
import { GivenStudents } from "./given-students";
import { TakeBackMenu } from "./take-back-menu";

/** Where several got stuck: the question, and who missed it the first time. */
function Stuck({ given: { students, stuck } }: { given: NamedAssignment }) {
  const t = useExtracted();

  return (
    <PageSection>
      <PageSectionTitle>{t("Where they got stuck")}</PageSectionTitle>
      <ListGroup>
        {stuck.map(({ id, personIds, text }) => {
          const people = students.filter(({ personId }) => personIds.includes(personId));

          return (
            <ListRow
              className="flex-col items-start gap-1 pb-4 sm:flex-row sm:items-center sm:gap-3 sm:py-2"
              key={id}
            >
              <ListRowContent>
                <ListRowTitle className="font-normal">{text}</ListRowTitle>
              </ListRowContent>
              <FaceStack
                people={people.map(({ name, personId }) => ({
                  initials: name.initials,
                  key: personId,
                }))}
              />
              <span className="sr-only">{people.map(({ name }) => name.short).join(", ")}</span>
            </ListRow>
          );
        })}
      </ListGroup>
    </PageSection>
  );
}

/** One thing a class was given: what waits for the teacher, where they got stuck, and who did it. */
export function GivenWork({
  given,
  reading,
}: {
  given: NamedAssignment;
  /** How they read, when it's a text to read aloud. */
  reading: ClassReading | null;
}) {
  const t = useExtracted();
  const locale = useAppLocale();

  const { canTakeBack, classId, className, dueOn, id, mayCheck, prompt, stuck, title, today } =
    given;

  const toCheck = given.students.filter(({ state }) => state === "toCheck").length;

  return (
    <PlaceChildPage
      actions={canTakeBack && <TakeBackMenu assignmentId={id} classId={classId} />}
      back={{ href: getClassWorkPath(classId), label: className }}
      bar={
        mayCheck &&
        toCheck > 0 && (
          <BottomBar>
            <EnterLink href={getCheckPath(id)}>
              {t("{count, plural, one {Check #} other {Check #}}", { count: toCheck })}
            </EnterLink>
          </BottomBar>
        )
      }
      className="gap-9"
      subtitle={
        dueOn &&
        dueOn >= today &&
        t({
          description: "When work is due. {day} is a weekday or a date.",
          message: "By {day}",
          values: { day: showComingDay({ day: dueOn, locale, today }) },
        })
      }
      title={title}
    >
      {prompt && (
        <p className="max-w-column text-base leading-7 wrap-anywhere whitespace-pre-line">
          {prompt}
        </p>
      )}
      <TextsFirst isOpen={false} linksToSource texts={given.texts} />
      {stuck.length > 0 && <Stuck given={given} />}
      {reading && reading.hard.length > 0 && (
        <HardWords hard={reading.hard} students={given.students} />
      )}
      {given.asked.length > 0 && (
        <PageSection>
          <PageSectionTitle>{t("What everyone answered")}</PageSectionTitle>
          <RoomTally questions={given.asked} />
        </PageSection>
      )}
      <div className="flex flex-col gap-3">
        <GivenStudents given={given} reading={reading} />
        {reading && reading.students.length > 0 && (
          <>
            {reading.range && <UsualPace range={reading.range} />}
            <BeingTested />
          </>
        )}
      </div>
      {reading && (
        <QuietDisclosure
          label={t({
            description: "Opens the text a class was given to read aloud.",
            message: "The text",
          })}
        >
          <p className="max-w-column pt-3 text-base leading-7 whitespace-pre-line">
            {reading.text}
          </p>
        </QuietDisclosure>
      )}
    </PlaceChildPage>
  );
}
