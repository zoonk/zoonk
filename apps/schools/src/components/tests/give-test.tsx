"use client";

import { getTestPath } from "@/lib/school-paths";
import { makeTestAction } from "@/lib/tests/test-actions";
import { useChange } from "@/lib/use-change";
import { readName } from "@zoonk/core/schools/places/read-name";
import { type OwnTest } from "@zoonk/core/schools/tests/own-tests";
import { type GiveMenu } from "@zoonk/core/schools/work/get-to-give";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { EnterButton, EnterLink } from "@zoonk/learn/_components/enter-button";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { PictureCard, PictureCards } from "@zoonk/learn/_components/picture-card";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { getSticker } from "@zoonk/learn/stickers/stickers";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Button } from "@zoonk/ui/components/button";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { ClassCircle } from "../look/class-circle";
import { getKindPicture } from "../look/kind-stickers";
import { SchoolCover } from "../look/school-cover";
import { useCopyTest } from "./give-again";
import { useTestLength } from "./use-test-length";
import { useTestReasons } from "./use-test-reasons";

const FEW = 5;
const SHOWN = 4;

/** As large in its card as a picture is. */
const CIRCLE = "72cqw";

type Made = { examKey?: string; isFirst?: boolean; startsEmpty?: boolean; title: string };

/** Those another class had, each a press away from being this one's own draft. */
function OwnTestCards({
  classSubjectId,
  tests,
}: {
  classSubjectId: string;
  tests: readonly OwnTest[];
}) {
  const locale = useAppLocale();
  const { copy } = useCopyTest();

  return tests.map(({ assignmentIds, classes, day, title, today }) => (
    <PictureCard
      art={
        <ClassCircle
          className="bg-background rounded-full"
          name={classes[0]?.name ?? ""}
          size={CIRCLE}
        />
      }
      key={assignmentIds[0]}
      open={{ onClick: () => copy({ assignmentId: assignmentIds[0] ?? "", classSubjectId }) }}
      title={title}
    >
      {formatIsoDate({ isoDate: day, locale, today })}
    </PictureCard>
  ));
}

/** The test still being made, or else a new one. */
function StartCover({
  busy,
  draft,
  hasLessons,
  onStart,
  title,
}: {
  busy: boolean;
  draft: GiveMenu["testDrafts"][number] | undefined;
  /** Ours come already picked. */
  hasLessons: boolean;
  onStart: () => void;
  /** What a new one asks about. */
  title: string;
}) {
  const t = useExtracted();

  return (
    <CoverShelf>
      {draft ? (
        <SchoolCover
          actions={
            <EnterLink href={getTestPath(draft.id)} size="lg">
              {t({
                description: "Goes back to a test its teacher is still making.",
                message: "Go on",
              })}
            </EnterLink>
          }
          line={t({
            description: "Under a test its teacher is still making.",
            message: "Not given yet",
          })}
          picture={getKindPicture("test")}
          title={draft.title}
        />
      ) : (
        <SchoolCover
          actions={
            <EnterButton busy={busy} onClick={onStart} size="lg">
              {hasLessons
                ? t({
                    description: "[button] Opens a new test with its questions already picked.",
                    message: "See the questions",
                  })
                : t({
                    description: "[button] Opens a new test for its teacher to write.",
                    message: "Write them",
                  })}
            </EnterButton>
          }
          picture={getKindPicture("test")}
          title={title}
        />
      )}
    </CoverShelf>
  );
}

/**
 * A test nobody has to write: the cover is the one still being made, or a new one on what was taught. Under it, every
 * other way to start one.
 */
export function GiveTest({ classSubjectId, menu }: { classSubjectId: string; menu: GiveMenu }) {
  const t = useExtracted();
  const router = useRouter();
  const language = useAppLocale();
  const { change, pending } = useChange(useTestReasons());
  const showLength = useTestLength();
  const [showsAll, setShowsAll] = useState(false);
  const { className, exams, hadFirstTest, hasCourse, hasLessons, languages, ownTests } = menu;
  const { subjectName, testDrafts } = menu;
  const subject = readName({ language, languages, name: subjectName });
  const hasFirst = hadFirstTest || testDrafts.some(({ isFirst }) => isFirst);
  const [draft, ...otherDrafts] = testDrafts;
  const shown = showsAll || ownTests.length <= FEW ? ownTests : ownTests.slice(0, SHOWN);

  const make = ({ isFirst = false, ...made }: Made) => {
    if (!pending) {
      change(() => makeTestAction({ classSubjectId, isFirst, ...made }), {
        onDone: ({ assignmentId }) => router.push(getTestPath(assignmentId)),
      });
    }
  };

  const title = t({
    description: "A new test's name. {subject} is a school subject, such as Math.",
    message: "{subject} test",
    values: { subject },
  });

  const firstTitle = t({
    description:
      "[whole-class] The year's first test, which shows what a class remembers from earlier years. {name} is the class, such as 6A.",
    message: "What {name} already knows",
    values: { name: className },
  });

  const ownWords = t({
    description: "A new test whose questions its teacher writes.",
    message: "Your own questions",
  });

  const taughtWords = t({
    description: "A new test on what a class was taught in the last weeks.",
    message: "What you taught lately",
  });

  const notGiven = t({
    description: "Under a test its teacher is still making.",
    message: "Not given yet",
  });

  const hasMore =
    draft !== undefined ||
    hasLessons ||
    (hasCourse && !hasFirst) ||
    exams.length > 0 ||
    ownTests.length > 0;

  const makeOwn = () => make({ startsEmpty: true, title });

  return (
    <>
      <StartCover
        busy={pending}
        draft={draft}
        hasLessons={hasLessons}
        onStart={() => (hasLessons ? make({ title }) : makeOwn())}
        title={hasLessons ? taughtWords : ownWords}
      />
      {hasMore && (
        <PageSection>
          <PageSectionTitle>{t("Something else")}</PageSectionTitle>
          <PictureCards>
            {draft && hasLessons && (
              <PictureCard
                open={{ onClick: () => make({ title }) }}
                picture={getKindPicture("test")}
                title={taughtWords}
              />
            )}
            {(draft || hasLessons) && (
              <PictureCard
                open={{ onClick: makeOwn }}
                picture={getKindPicture("writing")}
                title={ownWords}
              />
            )}
            {hasCourse && !hasFirst && (
              <PictureCard
                open={{ onClick: () => make({ isFirst: true, title: firstTitle }) }}
                picture={getSticker("seedling")}
                title={firstTitle}
              />
            )}
            {exams.map(({ key, minutes, name, part, questions, realQuestions }) => (
              <PictureCard
                key={key}
                open={{ onClick: () => make({ examKey: key, title: name }) }}
                picture={getSticker("alarm clock")}
                title={part ? `${name}, ${part}` : name}
              >
                {showLength({ of: realQuestions, questions })}
                {" · "}
                {t("{minutes, number} min", { minutes })}
              </PictureCard>
            ))}
            {otherDrafts.map(({ id, title: name }) => (
              <PictureCard
                key={id}
                open={{ href: getTestPath(id) }}
                picture={getKindPicture("test")}
                title={name}
              >
                {notGiven}
              </PictureCard>
            ))}
            <OwnTestCards classSubjectId={classSubjectId} tests={shown} />
          </PictureCards>
          {shown.length < ownTests.length && (
            <Button
              className="self-start"
              onClick={() => setShowsAll(true)}
              size="sm"
              variant="outline"
            >
              {t("Show all {count, number}", { count: ownTests.length })}
            </Button>
          )}
        </PageSection>
      )}
    </>
  );
}
