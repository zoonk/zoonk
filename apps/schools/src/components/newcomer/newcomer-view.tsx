"use client";

import { getClassKeysPath } from "@/lib/class-paths";
import { getNewMessagePath } from "@/lib/family-paths";
import { getStudentPath, getTestPath } from "@/lib/school-paths";
import { draftFirstTestAction } from "@/lib/tests/test-actions";
import { useChange } from "@/lib/use-change";
import { type Newcomer } from "@zoonk/core/schools/day/newcomer";
import { readName } from "@zoonk/core/schools/places/read-name";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { CoverFaces } from "@zoonk/learn/_components/cover-faces";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { PersonFace } from "@zoonk/learn/_components/person-face";
import { PictureCard } from "@zoonk/learn/_components/picture-card";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getSticker } from "@zoonk/learn/stickers/stickers";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { Door, Doors } from "../look/doors";
import { SchoolCover } from "../look/school-cover";
import { ThingHead } from "../look/thing-head";
import { useTestReasons } from "../tests/use-test-reasons";
import { SeatSheet } from "./seat-sheet";

const SHOWN = 3;

/** Somebody joining a class that already began: who shows them around first, then what else makes a good first day. */
export function NewcomerView({
  enrollmentId,
  newcomer,
}: {
  enrollmentId: string;
  newcomer: Newcomer;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const router = useRouter();
  const { change, pending } = useChange(useTestReasons());
  const [isSeating, setIsSeating] = useState(false);
  const { beside, classId, className, classmates, firstTests, languages } = newcomer;
  const { maySeeKeys, mayWriteFamily, name, personId, startsOn } = newcomer;
  const who = { name: name.short };

  const seatTitle = t({
    description: "Asks which student will show somebody new around. {name} is the new one.",
    message: "Who sits with {name}?",
    values: who,
  });

  const testTitle = t({
    description:
      "[one-student] The title of a new student's first test, which they read too. {name} is that student.",
    id: "studentFirstTest",
    message: "What {name} already knows",
    values: who,
  });

  const draftTest = (classSubjectId: string) => {
    if (!pending) {
      change(() => draftFirstTestAction({ classSubjectId, enrollmentId, title: testTitle }), {
        onDone: ({ assignmentId }) => router.push(getTestPath(assignmentId)),
      });
    }
  };

  return (
    <PlaceChildPage
      back={{ href: "/today", label: t("Today") }}
      header={
        <ThingHead
          art={<PersonFace isNamed person={{ id: personId, name: name.full }} size="100cqw" />}
          line={formatIsoDate({ isoDate: startsOn, locale, today: startsOn, weekday: true })}
          title={t({
            description: "{name} is a new student and {className} the class.",
            message: "{name} joins {className}",
            values: { className, name: name.short },
          })}
        />
      }
    >
      {!beside && classmates.length > 0 && (
        <CoverShelf>
          <SchoolCover
            actions={
              // oxlint-disable-next-line zoonk/main-action-in-bar -- A cover holds its own button.
              <EnterButton onClick={() => setIsSeating(true)} size="lg">
                {t({
                  description: "[button] Opens the class, to pick one student.",
                  message: "Pick somebody",
                })}
              </EnterButton>
            }
            art={
              <CoverFaces
                people={classmates
                  .slice(0, SHOWN)
                  .map((one) => ({ id: one.personId, name: one.name.full }))}
              />
            }
            title={seatTitle}
          />
        </CoverShelf>
      )}
      <Doors>
        {beside && (
          <Door
            art={
              <PersonFace
                isNamed
                person={{ id: beside.personId, name: beside.name.full }}
                size="72cqw"
              />
            }
            open={{ onClick: () => setIsSeating(true) }}
            title={t({
              description: "Who shows a new student around. {name} is the one beside them.",
              message: "With {name}",
              values: { name: beside.name.short },
            })}
          />
        )}
        {firstTests.map(({ classSubjectId, own, subjectName }) => (
          <PictureCard
            chevron={false}
            key={classSubjectId}
            open={
              own
                ? { href: getTestPath(own.assignmentId) }
                : { onClick: () => draftTest(classSubjectId) }
            }
            picture={getSticker("seedling")}
            state={own?.isDone ? "done" : "ready"}
            title={testTitle}
          >
            {readName({ language: locale, languages, name: subjectName })}
          </PictureCard>
        ))}
        {mayWriteFamily && (
          <Door
            kind="message"
            open={{ href: `${getNewMessagePath({ classId, personId })}&welcome=1` }}
            title={t({
              description: "[button] A teacher welcomes a new student's family.",
              message: "Write to the family",
            })}
          />
        )}
        {maySeeKeys && (
          <Door
            kind="loginCard"
            open={{ href: getClassKeysPath(classId) }}
            title={t("How students log in")}
          />
        )}
        <Door
          kind="theirWork"
          open={{ href: getStudentPath(personId) }}
          title={t({
            description: "Opens a student's own page. {name} is the student.",
            message: "{name}’s page",
            values: who,
          })}
        />
      </Doors>
      {isSeating && (
        <SeatSheet
          beside={beside}
          classmates={classmates}
          enrollmentId={enrollmentId}
          onClose={() => setIsSeating(false)}
          title={seatTitle}
        />
      )}
    </PlaceChildPage>
  );
}
