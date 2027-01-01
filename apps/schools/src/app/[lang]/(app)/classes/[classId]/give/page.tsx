import { SignInGate } from "@/components/app/sign-in-gate";
import { WaitingPage } from "@/components/app/waiting-page";
import { Pager } from "@/components/look/pager";
import { TextList } from "@/components/reading/text-list";
import { GiveTest } from "@/components/tests/give-test";
import { GiveCover } from "@/components/work/give-cover";
import { GiveKinds, useGivenKindNames } from "@/components/work/give-kinds";
import { GiveOwn } from "@/components/work/give-own";
import { GivePicked } from "@/components/work/give-picked";
import { LessonShelf, PracticeShelf } from "@/components/work/give-shelves";
import { GiveSubject } from "@/components/work/give-subject";
import { readId } from "@/lib/read-query";
import { readyOrMissing } from "@/lib/ready-or-missing";
import {
  GIVEN_KINDS,
  type GivenKind,
  getClassPath,
  getGivePath,
  getPiecePath,
} from "@/lib/school-paths";
import { getClass } from "@zoonk/core/schools/day/get-day";
import { type SeenClass } from "@zoonk/core/schools/day/see-class";
import { getSharedTask } from "@zoonk/core/schools/library/shared-tasks";
import { getGuesses } from "@zoonk/core/schools/work/get-guesses";
import {
  getRubrics,
  getTextsToGive,
  getWritingIdeas,
} from "@zoonk/core/schools/work/get-texts-to-give";
import { getGiveMenu, getToGive } from "@zoonk/core/schools/work/get-to-give";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { redirect } from "@zoonk/learner-web/i18n/navigation";
import { isUuid } from "@zoonk/utils/uuid";
import { type Metadata } from "next";
import { useExtracted } from "next-intl";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/classes/[classId]/give">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    title: t({
      description: "[button] A teacher gives a class something to do.",
      message: "Give work",
    }),
  };
}

/** Which class and subject something is for, and whom the teacher came here for, by person. */
type For = { classId: string; classSubjectId: string; forIds: string[] };

function useGiveBack({ classId, classSubjectId, forIds }: For) {
  const t = useExtracted();

  return {
    href: getGivePath({ classId, personIds: forIds, subjectId: classSubjectId }),
    label: t("Give work"),
  };
}

/** One kind of work, to pick one of. */
function Shelf({ children, kind, ...to }: React.PropsWithChildren<For & { kind: GivenKind }>) {
  const names = useGivenKindNames();

  return (
    <PlaceChildPage back={useGiveBack(to)} title={names[kind]}>
      {children}
    </PlaceChildPage>
  );
}

async function KindShelf({ kind, ...to }: For & { kind: "lesson" | "practice" | "test" }) {
  const { classId, classSubjectId, forIds } = to;
  const menu = readyOrMissing(await getGiveMenu({ classSubjectId })) ?? notFound();

  const shelf = {
    lesson: <LessonShelf {...{ classId, classSubjectId, menu }} personIds={forIds} />,
    practice: <PracticeShelf {...{ classId, classSubjectId, menu }} personIds={forIds} />,
    test: <GiveTest classSubjectId={classSubjectId} menu={menu} />,
  }[kind];

  return (
    <Shelf {...to} kind={kind}>
      {shelf}
    </Shelf>
  );
}

async function TextShelf(to: For) {
  const { classId, classSubjectId, forIds } = to;
  const texts = readyOrMissing(await getTextsToGive({ classSubjectId })) ?? notFound();

  return (
    <Shelf {...to} kind="readAloud">
      <TextList classId={classId} personIds={forIds} subjectId={classSubjectId} texts={texts} />
    </Shelf>
  );
}

/** Something in the teacher's own words, or that starts from what the library has to write. */
async function OwnWork({
  make,
  taskId,
  ...to
}: For & { make: "file" | "writing"; taskId?: string }) {
  const { classSubjectId } = to;
  const t = await getExtracted();

  const [toGive, rubrics, ideas, task] = await Promise.all([
    getToGive({ classSubjectId }),
    make === "writing" ? getRubrics({ classSubjectId }) : null,
    make === "writing" ? getWritingIdeas({ classSubjectId }) : [],
    taskId ? getSharedTask(taskId) : null,
  ]);

  if (taskId && !task) {
    notFound();
  }

  return (
    <GiveOwn
      {...to}
      back={
        task
          ? {
              href: getPiecePath({
                itemId: task.itemId,
                piece: "activity",
                subjectId: classSubjectId,
              }),
              label: task.content.title,
            }
          : {
              href: getGivePath({
                classId: to.classId,
                personIds: to.forIds,
                subjectId: classSubjectId,
              }),
              label: t("Give work"),
            }
      }
      given={readyOrMissing(toGive) ?? notFound()}
      ideas={ideas}
      key={`${make}:${taskId}`}
      make={make}
      rubrics={rubrics && readyOrMissing(rubrics)}
      task={task?.content ?? null}
    />
  );
}

/** One thing somebody picked. What isn't there opens what else there is for them. */
async function PickedOne({
  lessonId,
  skillId,
  textId,
  ...to
}: For & { lessonId?: string; skillId?: string; textId?: string }) {
  const { classId, classSubjectId, forIds } = to;

  const given =
    readyOrMissing(
      await getToGive({ classSubjectId, lessonId, personIds: forIds, skillId, textId }),
    ) ?? notFound();

  const { what } = given;

  if (!what) {
    return redirect({
      href: getGivePath({ classId, personIds: forIds, subjectId: classSubjectId }),
      locale: await getAppLocale(),
    });
  }

  return <GivePicked {...to} given={given} what={what} />;
}

/** The best guess, already filled in, and everything else a press away. */
async function BestGuess({
  asked,
  seen: { languages, name },
  subjects,
  ...to
}: For & {
  /** Which of the groups that are stuck, from 1. */
  asked: number;
  seen: SeenClass;
  subjects: SeenClass["subjects"];
}) {
  const { classId, classSubjectId, forIds } = to;

  const [t, menuAnswer, guesses] = await Promise.all([
    getExtracted(),
    getGiveMenu({ classSubjectId }),
    getGuesses({ classSubjectId }),
  ]);

  const menu = readyOrMissing(menuAnswer) ?? notFound();
  const at = Math.min(Math.max(asked, 1), Math.max(guesses.length, 1));
  // Whoever they came for has no guess of their own: the pictures ask what it should be.
  const guess = forIds.length === 0 ? guesses[at - 1] : undefined;

  const given =
    guess &&
    readyOrMissing(
      await getToGive({
        classSubjectId,
        personIds: guess.personIds,
        ...(guess.kind === "lesson" ? { lessonId: guess.lessonId } : { skillId: guess.skillId }),
      }),
    );

  const what = given?.what;

  const kinds = (
    <GiveKinds classId={classId} classSubjectId={classSubjectId} menu={menu} personIds={forIds} />
  );

  return (
    <PlaceChildPage
      action={
        <GiveSubject
          classId={classId}
          current={classSubjectId}
          languages={languages}
          subjects={subjects}
        />
      }
      back={{ href: getClassPath(classId), label: name }}
      title={t({
        description: "Over what a teacher may give a class. {name} is the class, such as 6A.",
        message: "What should {name} do?",
        values: { name },
      })}
    >
      {guess && given && what ? (
        <>
          <GiveCover
            chip={
              <Pager
                current={at}
                of={guesses.length}
                open={{
                  href: getGivePath({
                    classId,
                    guess: (at % guesses.length) + 1,
                    subjectId: classSubjectId,
                  }),
                }}
              />
            }
            classId={classId}
            classSubjectId={classSubjectId}
            forIds={guess.personIds}
            given={given}
            key={`${classSubjectId}:${at}`}
            what={what}
          />
          <PageSection>
            <PageSectionTitle>{t("Something else")}</PageSectionTitle>
            {kinds}
          </PageSection>
        </>
      ) : (
        kinds
      )}
    </PlaceChildPage>
  );
}

async function Give({ params, searchParams }: Props) {
  const [{ classId }, query] = await Promise.all([params, searchParams]);
  const answer = await getClass({ classId });

  if (answer.status === "signedOut") {
    return <SignInGate next={getGivePath({ classId })} />;
  }

  const seen = readyOrMissing(answer);
  const subjects = seen.subjects.filter(({ mayGiveWork }) => mayGiveWork);
  const asked = readId(query.subject);

  const { id: classSubjectId } =
    subjects.find(({ id }) => id === asked) ?? subjects[0] ?? notFound();

  const to: For = {
    classId,
    classSubjectId,
    forIds: typeof query.for === "string" ? query.for.split(",").filter((id) => isUuid(id)) : [],
  };

  const [lessonId, skillId, textId, taskId] = [
    readId(query.lesson),
    readId(query.skill),
    readId(query.text),
    readId(query.task),
  ];

  const make = GIVEN_KINDS.find((kind) => kind === query.make);

  if (lessonId || skillId || textId) {
    return (
      <PickedOne
        {...to}
        key={`${lessonId}:${skillId}:${textId}`}
        lessonId={lessonId}
        skillId={skillId}
        textId={textId}
      />
    );
  }

  if (taskId || make === "writing" || make === "file") {
    return <OwnWork {...to} make={make === "file" ? "file" : "writing"} taskId={taskId} />;
  }

  // A school without our lessons gives tests with its own questions.
  if (make === "test" || !seen.hasLessons) {
    return <KindShelf {...to} kind="test" />;
  }

  if (make === "lesson" || make === "practice") {
    return <KindShelf {...to} kind={make} />;
  }

  return make === "readAloud" ? (
    <TextShelf {...to} />
  ) : (
    <BestGuess {...to} asked={Number(query.guess) || 1} seen={seen} subjects={subjects} />
  );
}

export default function GivePage(props: Props) {
  return (
    <Suspense fallback={<WaitingPage from="classes" />}>
      <Give {...props} />
    </Suspense>
  );
}
