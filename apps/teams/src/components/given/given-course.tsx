import { MainLink, drawPicture, drawPractice } from "@/components/home/item-parts";
import { useStartWords } from "@/components/home/use-start-words";
import { getCompanyWordsPath, getNextPath, getPracticePath } from "@/lib/learn-paths";
import { getFinishPath } from "@/lib/required-paths";
import { type seeCourse } from "@zoonk/core/teams/lessons/see-course";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { CoverFrame } from "@zoonk/learn/_components/cover-frame";
import { type Ground } from "@zoonk/learn/_components/ground";
import { PictureCards } from "@zoonk/learn/_components/picture-card";
import { getSticker } from "@zoonk/learn/stickers/stickers";
import { type z } from "zod";
import { ASKED, useAsked } from "./asked-words";
import { CountIt } from "./count-it";
import { ExcuseRow } from "./course-facts";
import { findNext, isBegun } from "./find-next";
import { ChapterCards, LessonCard } from "./given-lessons";
import { GivenLine } from "./given-line";
import { StopCard } from "./stop-card";

type SeenCourse = z.output<typeof seeCourse.output>;
type InCompany = { company: string; ground: Ground };

const ASKED_STICKERS = {
  companyWords: "notice board",
  inPerson: "handshake",
  signature: "contract",
  signedSheet: "pencil",
  time: "stopwatch",
} as const satisfies Record<(typeof ASKED)[number], Parameters<typeof getSticker>[0]>;

type Next = "asked" | "lesson" | "practice" | "words" | null;

/** The conversation opens a course, until somebody goes on with its lessons first. */
function findWhatsNext({ lessons, practice, waitsFor }: SeenCourse): Next {
  const next = findNext(lessons);

  if (practice && !practice.isDone && (!next || !isBegun(lessons))) {
    return "practice";
  }

  if (waitsFor[0] === "companyWords") {
    return "words";
  }

  if (next) {
    return "lesson";
  }

  return ASKED.some((need) => waitsFor.includes(need)) ? "asked" : null;
}

function countShare({ companyWords, lessons, practice }: SeenCourse): number {
  const parts = [
    ...lessons.map(({ isDone, isKnown }) => isDone || isKnown),
    ...(practice ? [practice.isDone] : []),
    ...(companyWords ? [companyWords.isRead] : []),
  ];

  return parts.length > 0 ? parts.filter(Boolean).length / parts.length : 0;
}

/** What they do next, as large as Home's. */
function NextCover({
  company,
  course,
  ground,
  next,
}: InCompany & { course: SeenCourse; next: Exclude<Next, null> }) {
  const asked = useAsked();
  const toStart = useStartWords();
  const { givenId, lessons, practice, waitsFor } = course;
  const lesson = findNext(lessons);
  const need = ASKED.find((one) => waitsFor.includes(one)) ?? "signature";
  const isStarted = isBegun(lessons);

  const href =
    getNextPath({
      company,
      givenId,
      isStarted,
      isWordsNext: next === "words",
      lessonId: lesson?.id ?? null,
      practice: next === "practice" ? (practice?.situationId ?? null) : null,
    }) ?? getFinishPath(company, givenId);

  const drawn = {
    asked: { ...drawPicture(getSticker(ASKED_STICKERS[need])), title: asked[need].title },
    lesson: { ...drawPicture(lesson?.picture, { ground }), title: lesson?.title ?? "" },
    practice: {
      ...(practice?.who ? drawPractice(practice.who) : drawPicture(getSticker("speech bubble"))),
      title: practice?.title ?? "",
    },
    words: {
      ...drawPicture(getSticker(ASKED_STICKERS.companyWords), { ground }),
      title: asked.companyWords.title,
    },
  }[next];

  return (
    <CoverFrame
      line={(next === "lesson" && lesson?.line) || <GivenLine {...course} />}
      share={countShare(course)}
      subject={drawn.subject}
      title={drawn.title}
    >
      <MainLink href={href}>{toStart(isStarted)}</MainLink>
    </CoverFrame>
  );
}

/** What it may still wait for once its lessons are done. */
function AskedCards({
  company,
  course: { givenId, waitsFor },
  next,
}: Pick<InCompany, "company"> & { course: SeenCourse; next: Next }) {
  const asked = useAsked();
  const needs = ASKED.filter((need) => need !== "companyWords" && waitsFor.includes(need));

  return (next === "asked" ? needs.slice(1) : needs).map((need) => (
    <StopCard
      href={getFinishPath(company, givenId)}
      key={need}
      picture={getSticker(ASKED_STICKERS[need])}
      state="waiting"
      title={asked[need].title}
    />
  ));
}

export function GivenCourse({ company, ground, ...course }: InCompany & SeenCourse) {
  const { canCountAlone, chapters, companyWords, excuse, givenId, lessons, practice, title } =
    course;

  const asked = useAsked();
  const next = findWhatsNext(course);
  const nextId = next === "lesson" ? findNext(lessons)?.id : undefined;
  const isLong = chapters.length > 1;

  // One that left the course since is still theirs to finish.
  const listed = isLong ? lessons.filter(({ chapterId }) => chapterId === null) : lessons;

  const toCards = (isCheck: boolean) =>
    listed
      .filter((lesson) => lesson.isCheck === isCheck && lesson.id !== nextId)
      .map((lesson) => (
        <LessonCard company={company} givenId={givenId} key={lesson.id} lesson={lesson} />
      ));

  return (
    <>
      {excuse && <ExcuseRow excuse={excuse} />}
      {canCountAlone && <CountIt company={company} givenId={givenId} title={title} />}
      <CoverShelf>
        {next && <NextCover company={company} course={course} ground={ground} next={next} />}
        <PictureCards className="empty:hidden">
          {practice && next !== "practice" && (
            <StopCard
              href={getPracticePath({
                company,
                situationId: practice.situationId,
                workId: practice.workId ?? undefined,
              })}
              state={practice.isDone ? "done" : "ready"}
              title={practice.title}
              who={practice.who}
            />
          )}
          {toCards(false)}
          {companyWords && next !== "words" && (
            <StopCard
              href={getCompanyWordsPath(company, givenId)}
              picture={getSticker(ASKED_STICKERS.companyWords)}
              state={companyWords.isRead ? "done" : "waiting"}
              title={asked.companyWords.title}
            />
          )}
          {toCards(true)}
          <AskedCards company={company} course={course} next={next} />
        </PictureCards>
      </CoverShelf>
      {isLong && (
        <ChapterCards chapters={chapters} company={company} givenId={givenId} lessons={lessons} />
      )}
    </>
  );
}
