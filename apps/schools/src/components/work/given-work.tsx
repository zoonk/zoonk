"use client";

import { showNearDay } from "@/lib/school-clock";
import { getCheckPath, getClassWorkPath, getShowLessonPath } from "@/lib/school-paths";
import { type ClassReading } from "@zoonk/core/schools/reading/see-class-reading";
import { type NamedAssignment } from "@zoonk/core/schools/work/get-class-work";
import { type ClassWriting } from "@zoonk/core/schools/writing/see-class-writing";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { QuietDisclosure } from "@zoonk/learn/_components/quiet-disclosure";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { LearnLink } from "@zoonk/learn/learn-link";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { BottomBar } from "@zoonk/ui/components/bottom-bar";
import { buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { MonitorIcon, XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { StudentNames } from "../class/student-names";
import { BeingTested, HardWords, UsualPace } from "../reading/class-reading";
import { RoomTally } from "../room/room-tally";
import { ClassLevels } from "../writing/class-levels";
import { TextsFirst } from "../writing/text-first";
import { GivenStudents } from "./given-students";
import { TakeBackMenu } from "./take-back-menu";

/** One wrong answer several gave, or only who missed it when it was in their own words. */
function Said({
  said: { personIds, text },
  students,
}: Pick<NamedAssignment, "students"> & { said: NamedAssignment["stuck"][number]["said"][number] }) {
  return (
    <ListRowDescription className="flex items-baseline gap-2">
      {text !== null && (
        <>
          <XIcon
            aria-hidden="true"
            className="text-destructive-text size-3.5 shrink-0 self-center"
          />
          <span className="text-foreground min-w-0 font-medium wrap-anywhere">{text}</span>
        </>
      )}
      <StudentNames students={students.filter(({ personId }) => personIds.includes(personId))} />
    </ListRowDescription>
  );
}

/** Where several got stuck: the question, and what they answered instead. */
function Stuck({ given: { students, stuck } }: { given: NamedAssignment }) {
  const t = useExtracted();

  return (
    <PageSection>
      <PageSectionTitle>{t("Where they got stuck")}</PageSectionTitle>
      <ListGroup>
        {stuck.map(({ id, said, text }) => (
          <ListRow key={id}>
            <ListRowContent className="gap-1.5 py-3">
              <ListRowTitle className="font-normal">{text}</ListRowTitle>
              {said.map((one) => (
                <Said key={one.text} said={one} students={students} />
              ))}
            </ListRowContent>
          </ListRow>
        ))}
      </ListGroup>
    </PageSection>
  );
}

/** Goes through the lesson with the class, on its board. */
function ShowIt({
  className,
  given: { classId, classSubjectId, id, lessonId },
}: {
  className: string;
  given: NamedAssignment;
}) {
  const t = useExtracted();

  return (
    lessonId && (
      <LearnLink
        className={cn(buttonVariants({ size: "lg", variant: "outline" }), className)}
        href={getShowLessonPath({
          classId,
          from: { givenId: id },
          lessonId,
          subjectId: classSubjectId,
        })}
      >
        <MonitorIcon aria-hidden="true" data-icon="inline-start" />
        {t("Show on a big screen")}
      </LearnLink>
    )
  );
}

/** One thing a class was given: what waits for the teacher, where they got stuck, and who did it. */
export function GivenWork({
  given,
  reading,
  writing,
}: {
  given: NamedAssignment;
  /** How they read, when it's a text to read aloud. */
  reading: ClassReading | null;
  /** Where they stand on each point, when it's a text. */
  writing: ClassWriting | null;
}) {
  const t = useExtracted();
  const locale = useAppLocale();

  const { canTakeBack, classId, className, dueOn, id, mayCheck, prompt, stuck, title, today } =
    given;

  const toCheck = given.students.filter(({ state }) => state === "toCheck").length;

  return (
    <PlaceChildPage
      action={given.mayShow && <ShowIt className="max-sm:hidden" given={given} />}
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
          values: { day: showNearDay({ day: dueOn, locale, today }) },
        })
      }
      title={title}
    >
      {given.mayShow && <ShowIt className="sm:hidden" given={given} />}
      {writing && writing.points.length > 0 && <ClassLevels given={given} writing={writing} />}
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
