import { SignInGate } from "@/components/app/sign-in-gate";
import { WaitingPage } from "@/components/app/waiting-page";
import { Pager } from "@/components/look/pager";
import { TextList } from "@/components/reading/text-list";
import { GiveTest } from "@/components/tests/give-test";
import { GiveCover } from "@/components/work/give-cover";
import { GiveDraft } from "@/components/work/give-draft";
import { GiveKinds } from "@/components/work/give-kinds";
import { GivePicked } from "@/components/work/give-picked";
import { LessonShelf, PracticeShelf } from "@/components/work/give-shelves";
import { GiveSubjects } from "@/components/work/give-subjects";
import { useGivenKindNames } from "@/components/work/use-given-kind-names";
import { readGiveTo, readId } from "@/lib/read-query";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { GIVEN_KINDS, type GivenKind, getClassPath, getGivePath } from "@/lib/school-paths";
import { getClass } from "@zoonk/core/schools/day/get-day";
import { type SeenClass } from "@zoonk/core/schools/day/see-class";
import { getGuesses } from "@zoonk/core/schools/work/get-guesses";
import { getTextsToGive } from "@zoonk/core/schools/work/get-texts-to-give";
import { getGiveMenu, getToGive } from "@zoonk/core/schools/work/get-to-give";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { LearnLink } from "@zoonk/learn/learn-link";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { redirect } from "@zoonk/learner-web/i18n/navigation";
import { buttonVariants } from "@zoonk/ui/components/button";
import { type Metadata } from "next";
import { useExtracted } from "next-intl";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { OwnWork } from "./own-work";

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
type For = { classId: string; classSubjectId: string; dueOn?: string | null; forIds: string[] };

function useGiveBack({ classId, classSubjectId, dueOn, forIds }: For) {
  const t = useExtracted();

  return {
    href: getGivePath({ classId, dueOn, personIds: forIds, subjectId: classSubjectId }),
    label: t("Give work"),
  };
}

/** What isn't there anymore opens what else there is for them. */
async function openChoices({ classId, classSubjectId, dueOn, forIds }: For) {
  return redirect({
    href: getGivePath({ classId, dueOn, personIds: forIds, subjectId: classSubjectId }),
    locale: await getAppLocale(),
  });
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

  if (
    (kind === "practice" && menu.skills.length === 0) ||
    (kind === "lesson" && forIds.length > 0 && menu.lessons.length === 0)
  ) {
    return openChoices(to);
  }

  const shelf = {
    lesson: (
      <LessonShelf {...{ classId, classSubjectId, menu }} dueOn={to.dueOn} personIds={forIds} />
    ),
    practice: (
      <PracticeShelf {...{ classId, classSubjectId, menu }} dueOn={to.dueOn} personIds={forIds} />
    ),
    test: <GiveTest classSubjectId={classSubjectId} menu={menu} />,
  }[kind];

  return (
    <Shelf {...to} kind={kind}>
      {shelf}
    </Shelf>
  );
}

async function OnlyTests({
  classId,
  classSubjectId,
  seen: { languages, name },
  subjects,
}: For & { seen: SeenClass; subjects: SeenClass["subjects"] }) {
  const [t, menu] = await Promise.all([getExtracted(), getGiveMenu({ classSubjectId })]);

  return (
    <PlaceChildPage
      back={{ href: getClassPath(classId, classSubjectId), label: name }}
      title={t({ description: "Something a teacher may give a class.", message: "A test" })}
    >
      <GiveSubjects
        classId={classId}
        current={classSubjectId}
        languages={languages}
        subjects={subjects}
      />
      <GiveTest classSubjectId={classSubjectId} menu={readyOrMissing(menu) ?? notFound()} />
    </PlaceChildPage>
  );
}

async function TextShelf(to: For) {
  const { classId, classSubjectId, forIds } = to;
  const texts = readyOrMissing(await getTextsToGive({ classSubjectId })) ?? notFound();

  return (
    <Shelf {...to} kind="readAloud">
      <TextList
        dueOn={to.dueOn}
        classId={classId}
        personIds={forIds}
        subjectId={classSubjectId}
        texts={texts}
      />
    </Shelf>
  );
}

/** One thing somebody picked. */
async function PickedOne({
  lessonId,
  skillId,
  textId,
  ...to
}: For & { lessonId?: string; skillId?: string; textId?: string }) {
  const { classSubjectId, forIds } = to;

  const given =
    readyOrMissing(
      await getToGive({ classSubjectId, lessonId, personIds: forIds, skillId, textId }),
    ) ?? notFound();

  const { what } = given;

  if (!what) {
    return openChoices(to);
  }

  return (
    <GiveDraft {...to}>
      <GivePicked {...to} given={given} what={what} />
    </GiveDraft>
  );
}

/** The best guess, already filled in, and everything else a press away. */
async function BestGuess({
  asked,
  isAfterClass,
  seen: { languages, name },
  subjects,
  ...to
}: For & {
  /** Which of the groups that are stuck, from 1. */
  asked: number;
  /** They just ended the class, and may have nothing to give. */
  isAfterClass: boolean;
  seen: SeenClass;
  subjects: SeenClass["subjects"];
}) {
  const { classId, classSubjectId, forIds } = to;

  const [t, menuAnswer, guesses] = await Promise.all([
    getExtracted(),
    getGiveMenu({ classSubjectId }),
    getGuesses({ classSubjectId, personIds: forIds }),
  ]);

  const menu = readyOrMissing(menuAnswer) ?? notFound();
  const at = Math.min(Math.max(asked, 1), Math.max(guesses.length, 1));
  const guess = guesses[at - 1];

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

  const { canListen, lessons, skills, topics } = menu;
  const targets = guess && what ? guess.personIds : forIds;
  const kinds = (
    <GiveKinds
      classId={classId}
      classSubjectId={classSubjectId}
      menu={{ canListen, lessons, skills, topics }}
      personIds={forIds}
    />
  );

  return (
    <GiveDraft
      dueOn={to.dueOn}
      forIds={targets}
      key={JSON.stringify([classSubjectId, at, targets, to.dueOn])}
    >
      <PlaceChildPage
        actions={
          isAfterClass && (
            <LearnLink
              className={buttonVariants({ size: "bar", variant: "outline" })}
              href="/today"
            >
              {t({
                description: "[button] Ends a class without giving it homework.",
                message: "Not today",
              })}
            </LearnLink>
          )
        }
        back={{ href: getClassPath(classId, classSubjectId), label: name }}
        title={t({
          description: "Over what a teacher may give a class. {name} is the class, such as 6A.",
          message: "What should {name} do?",
          values: { name },
        })}
      >
        <GiveSubjects
          classId={classId}
          current={classSubjectId}
          languages={languages}
          subjects={subjects}
        />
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
                      dueOn: to.dueOn,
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
    </GiveDraft>
  );
}

async function Give({ params, searchParams }: Props) {
  const [{ classId }, query] = await Promise.all([params, searchParams]);
  const { dueOn, personIds } = readGiveTo(query);
  const [lessonId, skillId, textId, taskId] = [
    readId(query.lesson),
    readId(query.skill),
    readId(query.text),
    readId(query.task),
  ];

  const make = GIVEN_KINDS.find((kind) => kind === query.make);

  const asked = readId(query.subject);
  const next = getGivePath({
    classId,
    dueOn,
    personIds,
    subjectId: asked,
    lessonId,
    skillId,
    textId,
    taskId,
    make,
  });
  const answer = await getClass({ classId });

  if (answer.status === "signedOut") {
    return <SignInGate next={next} />;
  }

  const seen = readyOrMissing(answer);
  const subjects = seen.subjects.filter(({ mayGiveWork }) => mayGiveWork);
  const { id: classSubjectId } =
    subjects.find(({ id }) => id === asked) ?? subjects[0] ?? notFound();

  const to: For = { classId, classSubjectId, dueOn, forIds: personIds };

  if (lessonId || skillId || textId) {
    return <PickedOne {...to} key={next} lessonId={lessonId} skillId={skillId} textId={textId} />;
  }

  if (taskId || make === "writing" || make === "file") {
    return (
      <GiveDraft {...to} key={next}>
        <OwnWork {...to} make={make === "file" ? "file" : "writing"} taskId={taskId} />
      </GiveDraft>
    );
  }

  // A school without our lessons gives tests with its own questions, so they're the whole page.
  if (!seen.hasLessons && personIds.length > 0) {
    notFound();
  }

  if (!seen.hasLessons) {
    return <OnlyTests {...to} seen={seen} subjects={subjects} />;
  }

  if (make === "test" && personIds.length > 0) {
    return openChoices(to);
  }

  if (make === "lesson" || make === "practice" || make === "test") {
    return <KindShelf {...to} kind={make} />;
  }

  return make === "readAloud" ? (
    <TextShelf {...to} />
  ) : (
    <BestGuess
      isAfterClass={query.after === "class"}
      {...to}
      asked={Number(query.guess) || 1}
      seen={seen}
      subjects={subjects}
    />
  );
}

export default function GivePage(props: Props) {
  return (
    <Suspense fallback={<WaitingPage from="classes" />}>
      <Give {...props} />
    </Suspense>
  );
}
