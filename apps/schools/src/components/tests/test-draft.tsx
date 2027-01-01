"use client";

import { showPastDay } from "@/lib/school-clock";
import { getClassWorkPath, getGivePath } from "@/lib/school-paths";
import { changeTestAction, dropTestAction, giveTestAction } from "@/lib/tests/test-actions";
import { makeClassTest } from "@/lib/tests/test-making";
import { useChange } from "@/lib/use-change";
import { type TestPage } from "@zoonk/core/schools/tests/get-test";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { FactSegments } from "@zoonk/ui/components/fact-segments";
import { FileTextIcon, ListIcon } from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";
import { useOptimistic, useState } from "react";
import { KindPicture } from "../look/picture";
import { ThingHead } from "../look/thing-head";
import { AudienceField } from "../work/audience-field";
import { type Audience, useAudienceWords } from "../work/use-audience";
import { DayField } from "./day-field";
import { DraftBody } from "./draft-body";
import { DraftTestMenu } from "./draft-test-menu";
import { TestSettings, hasSettings } from "./test-settings";
import { type When, isGoodWhen, toSentWhen } from "./test-when";
import { useTestDays } from "./use-test-days";
import { useTestLength } from "./use-test-length";
import { useTestReasons } from "./use-test-reasons";
import { WayTiles } from "./way-tiles";

function DraftMenu({
  assignmentId,
  isOnPaper,
  onPaper,
  title,
}: {
  assignmentId: string;
  isOnPaper: boolean;
  /** Turns between its questions and the page students get. Null while it has none, or isn't on paper. */
  onPaper: (() => void) | null;
  title: string;
}) {
  const t = useExtracted();
  const router = useRouter();
  const { change, pending } = useChange(useTestReasons());

  return (
    <DraftTestMenu
      busy={pending}
      onDelete={() =>
        change(() => dropTestAction(assignmentId), {
          onDone: ({ classId }) => router.push(getClassWorkPath(classId)),
        })
      }
      onRename={(next, done) =>
        change(
          () => changeTestAction({ assignmentId, change: { kind: "title", title: next } }),
          done,
        )
      }
      title={title}
    >
      {onPaper && (
        <DropdownMenuItem onClick={onPaper}>
          {isOnPaper ? <ListIcon aria-hidden="true" /> : <FileTextIcon aria-hidden="true" />}
          {isOnPaper ? t("See the questions") : t("See it on paper")}
        </DropdownMenuItem>
      )}
    </DraftTestMenu>
  );
}

/**
 * What its teacher picked, or what's likeliest: paper is printed ahead, for the next time the class meets, and
 * screens and cards are for today. Hours are only a screen's.
 */
function startWhen({
  picked,
  test: { firstDay, nextDay, round, way },
}: {
  picked: When | null;
  test: Pick<TestPage, "firstDay" | "nextDay" | "round" | "way">;
}): When {
  if (way === "screens") {
    const { ends = "", lastDay = "", starts = "" } = picked ?? {};
    return { day: picked?.day || firstDay, ends, lastDay, starts };
  }

  const anyDay = round ? firstDay : "";
  const usual = way === "paper" ? (nextDay ?? anyDay) : firstDay;
  return { day: picked?.day ?? usual, ends: "", lastDay: "", starts: "" };
}

/** Whom it's for, already answered: the whole class, until somebody is left out of it. */
function TakersField({
  assignmentId,
  test: { canBeFor, className, isForAll, students },
}: {
  assignmentId: string;
  test: Pick<TestPage, "canBeFor" | "className" | "isForAll" | "students">;
}) {
  const { change } = useChange(useTestReasons());
  const saved = isForAll ? null : students.map(({ enrollmentId }) => enrollmentId);
  const [audience, show] = useOptimistic<Audience>(saved);

  return (
    canBeFor && (
      <AudienceField
        audience={audience}
        className="w-full"
        given={{ className, isForAll: true, students: canBeFor }}
        onPick={(picked) =>
          change(
            () =>
              changeTestAction({
                assignmentId,
                change: { enrollmentIds: picked ?? [], kind: "students" },
              }),
            { show: () => show(picked) },
          )
        }
      />
    )
  );
}

/** Under its title: whom it's for when that's settled and isn't everybody, how long it is, and its last day. */
function useAbout() {
  const t = useExtracted();
  const format = useFormatter();
  const showLength = useTestLength();
  const showDays = useTestDays();
  const locale = useAppLocale();

  return ({
    canBeFor,
    className,
    exam,
    isForAll,
    minutes,
    questions,
    round,
    students,
    today,
  }: TestPage) => [
    round && className,
    round &&
      (round.lastDay < today
        ? t({
            description:
              "Under a test the school gave its classes to take on certain days, once they're over.",
            message: "Its last day was {day}",
            values: { day: showPastDay({ day: round.lastDay, locale, today }) },
          })
        : showDays({ day: round.lastDay, opensOn: round.firstDay, today })),
    !isForAll && !canBeFor && format.list(students.map(({ name }) => name.full)),
    questions.length > 0 && showLength({ of: exam?.questions, questions: questions.length }),
    minutes ? t("{minutes, number} min", { minutes }) : null,
  ];
}

/**
 * A test that's already made: its questions, each one press from another, and how and when the class takes it.
 * Everything else about it is behind "Change it".
 */
export function TestDraft({
  assignmentId,
  isPrinting,
  onPrint,
  test,
}: {
  assignmentId: string;
  isPrinting: boolean;
  onPrint: () => void;
  test: TestPage;
}) {
  const t = useExtracted();
  const { change, pending } = useChange(useTestReasons());
  const about = useAbout()(test);
  const [picked, setPicked] = useState<When | null>(null);
  const [isOnPaper, setIsOnPaper] = useState(false);
  const [isChanging, setIsChanging] = useState(false);
  const { classId, className, classSubjectId, hasLessons, isForAll, questions } = test;
  const { round, students, title, way } = test;
  const isOnScreens = way === "screens";
  const when = startWhen({ picked, test });
  const last = round?.lastDay;
  // What an office made is its own to change: the class's teacher says how, when and who needs it another way.
  const making = round ? null : makeClassTest(assignmentId);
  // Past the days the school picked, it's only to read.
  const isOver = last !== undefined && last < test.today;
  const hasPaper = way === "paper" && questions.length > 0;

  const isReady =
    questions.length > 0 && isGoodWhen({ hasHours: isOnScreens, last, today: test.firstDay, when });

  const give = () =>
    change(() => giveTestAction({ assignmentId, when: toSentWhen(when) }), {
      onDone: () => {
        globalThis.scrollTo({ top: 0 });

        if (way === "paper") {
          onPrint();
        }
      },
    });

  const { nameGiving } = useAudienceWords({ className, isForAll: true, students });
  const giving = nameGiving(isForAll ? null : students.map(({ enrollmentId }) => enrollmentId));

  return (
    <PlaceChildPage
      actions={
        making && (
          <DraftMenu
            assignmentId={assignmentId}
            isOnPaper={isOnPaper}
            onPaper={hasPaper ? () => setIsOnPaper(!isOnPaper) : null}
            title={title}
          />
        )
      }
      back={
        round
          ? { href: "/today", label: t("Today") }
          : {
              href: getGivePath({ classId, make: "test", subjectId: classSubjectId }),
              label: t({ description: "Something a teacher may give a class.", message: "A test" }),
            }
      }
      bar={
        !isOver && (
          <BottomBar>
            <BottomBarActions>
              {hasSettings(test) && (
                <Button onClick={() => setIsChanging(true)} size="xl" variant="outline">
                  {t({ description: "Opens what can be changed.", message: "Change it" })}
                </Button>
              )}
              <EnterButton busy={pending || isPrinting} disabled={!isReady} onClick={give}>
                {way === "paper"
                  ? t({
                      description:
                        "[button] Gives a test to a class and prints one for each student.",
                      message: "{count, plural, one {Print # test} other {Print # tests}}",
                      values: { count: students.length },
                    })
                  : giving.button}
              </EnterButton>
            </BottomBarActions>
          </BottomBar>
        )
      }
      header={
        <ThingHead
          art={<KindPicture kind="test" />}
          line={about.some(Boolean) && <FactSegments facts={about} />}
          title={title}
        />
      }
    >
      <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-x-14">
        {!isOver && (
          <div className="flex flex-col gap-3 lg:order-last">
            {!test.isHeard && (
              <WayTiles assignmentId={assignmentId} hasScreens={hasLessons} way={way} />
            )}
            <DayField
              hasHours={isOnScreens}
              last={last}
              onChange={setPicked}
              today={test.firstDay}
              when={when}
            />
            <TakersField assignmentId={assignmentId} test={test} />
          </div>
        )}
        <DraftBody
          assignmentId={assignmentId}
          isOnPaper={isOnPaper && hasPaper}
          making={making}
          test={test}
        />
      </div>
      {isChanging && (
        <TestSettings
          assignmentId={assignmentId}
          onClose={() => setIsChanging(false)}
          test={test}
        />
      )}
    </PlaceChildPage>
  );
}
