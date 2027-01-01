"use client";

import { getGivenPointsPath } from "@/lib/check-paths";
import { showNearDay } from "@/lib/school-clock";
import { getCheckPath, getClassWorkPath } from "@/lib/school-paths";
import { type ClassReading } from "@zoonk/core/schools/reading/see-class-reading";
import { type NamedAssignment } from "@zoonk/core/schools/work/get-class-work";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { LessonPicture } from "@zoonk/learn/_components/lesson-picture";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { PictureRow } from "@zoonk/learn/_components/picture-row";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { BottomBar } from "@zoonk/ui/components/bottom-bar";
import { useExtracted } from "next-intl";
import { getKindPicture } from "../look/kind-stickers";
import { ThingHead } from "../look/thing-head";
import { HardWords, ReadingNote } from "../reading/class-reading";
import { RoomTally } from "../room/room-tally";
import { GivenMenu } from "./given-menu";
import { GivenWall } from "./given-wall";
import { StuckQuestions } from "./stuck-questions";

const PICTURE = 96;

/** One thing a class was given: how much of it is in, what to teach again, and where everybody is with it. */
export function GivenWork({
  given,
  hasPoints,
  reading,
}: {
  given: NamedAssignment;
  /** A text read for some points, which a page of its own shows class by class. */
  hasPoints: boolean;
  /** How they read, when it's a text to read aloud. */
  reading: ClassReading | null;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const { asked, classId, dueOn, id, kind, mayCheck, picture, students, title, today } = given;
  const toCheck = students.filter(({ state }) => state === "toCheck").length;
  const isIn = students.filter(({ state }) => state === "done" || state === "toCheck").length;

  const isRead = reading !== null && reading.students.length > 0;

  const wall = <GivenWall given={given} reading={reading} />;

  return (
    <PlaceChildPage
      actions={<GivenMenu given={given} readAloud={reading?.text ?? null} />}
      back={{
        href: getClassWorkPath(classId),
        label: t({
          description: "[class-work] Everything a class was given to do.",
          message: "Their work",
        }),
      }}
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
      className="gap-7"
      header={
        <ThingHead
          art={<LessonPicture picture={picture ?? getKindPicture(kind)} size={PICTURE} />}
          line={
            dueOn &&
            dueOn >= today &&
            t({
              description: "When work is due. {day} is a weekday or a date.",
              message: "By {day}",
              values: { day: showNearDay({ day: dueOn, locale, today }) },
            })
          }
          readout={
            kind !== "quickCheck" && (
              <BigQuantity>
                {t({
                  description: "How many students did something, of everybody it's for.",
                  message: "{count, number} of {of, number}",
                  values: { count: isIn, of: students.length },
                })}
              </BigQuantity>
            )
          }
          title={title}
        />
      }
    >
      <StuckQuestions given={given} />
      {reading && reading.hard.length > 0 && <HardWords hard={reading.hard} students={students} />}
      {asked.length > 0 && <RoomTally questions={asked} />}
      {hasPoints && (
        <ListGroup className="max-w-column">
          <PictureRow
            open={{ href: getGivenPointsPath(id) }}
            picture={getKindPicture("writing")}
            title={t({
              description: "Opens how a class did on each thing its texts were read for.",
              message: "Each point",
            })}
          />
        </ListGroup>
      )}
      {isRead ? (
        <PageSection>
          <PageSectionTitle>{t("Words a minute")}</PageSectionTitle>
          {wall}
          <ReadingNote range={reading.range} />
        </PageSection>
      ) : (
        wall
      )}
    </PlaceChildPage>
  );
}
