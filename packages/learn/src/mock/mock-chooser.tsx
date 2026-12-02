"use client";

import { type MockOptionView, type MockOptionsView } from "@zoonk/core/exams/mocks/mock-contract";
import { useExtracted } from "next-intl";
import { type ReactNode, useEffect, useEffectEvent, useState } from "react";
import { ChoiceRows } from "../_components/choice-rows";
import { DetailContent } from "../_components/detail-page";
import { PageSectionTitle } from "../_components/page";
import { type Subject } from "../_components/subject-label";
import { AreaDot, getAreaSubjects } from "../exam/exam-areas";
import { useChoiceLine } from "../writing/writing-choice";
import { useGradingReturnsLine } from "../writing/writing-labels";
import { DurationBar } from "./duration-bar";
import { ChooserLastMock } from "./mock-chooser-last-mock";
import { ChooserBar, ChooserHeader, ChooserLayout } from "./mock-chooser-page";
import { type MockChooserStatus, getMockOptionKey, getPreparingKey } from "./mock-chooser-parts";
import { getExamTests, useMockOptionDetail, useMockOptionName } from "./mock-option-labels";
import { OptionMarks, OptionSize } from "./mock-option-parts";
import { type MockWriting } from "./mock-preparing";

export { type MockChooserStatus, getMockOptionKey } from "./mock-chooser-parts";
export { type MockWriting } from "./mock-preparing";

type MockChooserHrefs = { mock: (id: string) => string };

const READ_AGAIN_MS = 15_000;

function useReadAgainWhile({ readAgain, waiting }: { readAgain: () => void; waiting: boolean }) {
  const read = useEffectEvent(() => {
    if (document.visibilityState === "visible") {
      readAgain();
    }
  });

  useEffect(() => {
    if (!waiting) {
      return;
    }

    const timer = setInterval(read, READ_AGAIN_MS);
    document.addEventListener("visibilitychange", read);

    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", read);
    };
  }, [waiting]);
}

function hasWrittenTest(option: MockOptionView): boolean {
  return (
    option.kind === "written" || (option.sections ?? []).some(({ kind }) => kind === "written")
  );
}

/** The exam choices a mock's written test waits for, from the options or from a refused start. */
function getPendingChoice(option: MockOptionView, status: MockChooserStatus): string[] | null {
  const pending = [
    option.availability,
    ...(option.sections ?? []).map((section) => section.availability),
  ].find((availability) => availability?.status === "needsChoice");

  if (pending) {
    return pending.choiceGroups;
  }

  return status.kind === "needsChoice" && hasWrittenTest(option) ? status.choiceGroups : null;
}

/** Why an option can't start now, said on its own row the way Today says it. */
function useRowLimit(status: MockChooserStatus) {
  const choiceLine = useChoiceLine();
  const gradingReturns = useGradingReturnsLine();

  return function rowLimit(option: MockOptionView): string | null {
    const choiceGroups = getPendingChoice(option, status);

    if (choiceGroups) {
      return choiceLine(choiceGroups);
    }

    return status.kind === "writingUsedUp" && hasWrittenTest(option)
      ? gradingReturns(status.returnsOn)
      : null;
  };
}

function useMockChoices({
  longest,
  options,
  rowLimit,
  severalDays,
  subjects,
  tests = 0,
}: {
  longest: number;
  options: readonly MockOptionView[];
  rowLimit: (option: MockOptionView) => string | null;
  severalDays: boolean;
  subjects: Map<string, Subject>;
  tests?: number;
}) {
  const name = useMockOptionName();
  const detail = useMockOptionDetail();

  return options.map((option) => {
    // An exam taken as one test reads its options as it always did; its sections say nothing new.
    const shown = tests > 1 ? option : { ...option, sections: undefined };

    return {
      description: detail(shown, severalDays) ?? undefined,
      figure: <DurationBar className="mt-2.5 mb-1" longest={longest} minutes={option.minutes} />,
      label: name({ option: shown, severalDays, tests }),
      marks:
        option.kind === "area" ? (
          <AreaDot subject={subjects.get(option.areas[0] ?? option.area ?? "") ?? "general"} />
        ) : (
          <OptionMarks option={option} subjects={subjects} />
        ),
      note: rowLimit(option) ?? undefined,
      trailing: <OptionSize option={option} />,
      value: getMockOptionKey(option),
    };
  });
}

function OptionGroup({
  choices,
  id,
  label,
  onPick,
  picked,
  title,
}: {
  choices: ReturnType<typeof useMockChoices>;
  id: string;
  label: string;
  onPick: (key: string) => void;
  picked: string | null;
  title: string | null;
}) {
  if (choices.length === 0) {
    return null;
  }

  return (
    <section aria-labelledby={title ? id : undefined} className="flex flex-col gap-1">
      {title && <PageSectionTitle id={id}>{title}</PageSectionTitle>}
      <ChoiceRows
        choices={choices}
        label={label}
        onChange={onPick}
        stackOnPhone={false}
        value={choices.some((choice) => choice.value === picked) ? picked : null}
      />
    </section>
  );
}

/**
 * An exam of several tests lists each test and all of them first, then the shorter, objective-only
 * options; any other exam lists the exam, then one subject.
 */
function MockOptionLists({
  onPick,
  picked,
  rowLimit,
  severalDays,
  view,
}: {
  onPick: (key: string) => void;
  picked: string | null;
  rowLimit: (option: MockOptionView) => string | null;
  severalDays: boolean;
  view: MockOptionsView;
}) {
  const t = useExtracted();
  const tests = severalDays ? 0 : getExamTests(view.options);

  const leads = (option: MockOptionView) =>
    tests > 1 ? option.kind !== "half" && option.kind !== "area" : option.kind !== "area";

  const exam = view.options.filter((option) => leads(option));
  const rest = view.options.filter((option) => !leads(option));
  const longest = Math.max(...view.options.map((option) => option.minutes));
  const subjects = getAreaSubjects(view.options.flatMap((option) => option.areas));
  const shared = { longest, rowLimit, severalDays, subjects };
  const examChoices = useMockChoices({ ...shared, options: exam, tests });
  const restChoices = useMockChoices({ ...shared, options: rest });

  const examTitle =
    tests > 1
      ? t("{count, plural, other {Your exam has # tests}}", { count: tests })
      : t("The exam");

  const restTitle = tests > 1 ? t("Shorter, objective questions only") : t("One subject");

  return (
    <div className="flex flex-col gap-6">
      <OptionGroup
        choices={examChoices}
        id="mock-exam-title"
        label={examTitle}
        onPick={onPick}
        picked={picked}
        title={restChoices.length > 0 || tests > 1 ? examTitle : null}
      />
      <OptionGroup
        choices={restChoices}
        id="mock-subjects-title"
        label={restTitle}
        onPick={onPick}
        picked={picked}
        title={restTitle}
      />
    </div>
  );
}

function getFirstPick(view: MockOptionsView): string | null {
  const first = view.options.find((option) => option.kind === "half") ?? view.options[0];
  return first ? getMockOptionKey(first) : null;
}

type MockChooserProps = {
  bar: ReactNode;
  busy: boolean;
  hrefs: MockChooserHrefs;
  onStart: (option: MockOptionView) => void;
  readAgain: () => void;
  /** The run writing the mock the learner asked for, while it's being prepared. */
  readWriting: () => Promise<MockWriting>;
  goalId: string;
  status: MockChooserStatus;
  view: MockOptionsView;
};

export function MockChooserScreen({
  bar,
  busy,
  hrefs,
  onStart,
  readAgain,
  goalId,
  readWriting,
  status,
  view,
}: MockChooserProps) {
  const t = useExtracted();
  // The shortest whole-exam size is picked as the page opens, so Start is never a dead end.
  const [picked, setPicked] = useState<string | null>(() => getFirstPick(view));
  const option = view.options.find((candidate) => getMockOptionKey(candidate) === picked) ?? null;
  const severalDays = view.options.filter((candidate) => candidate.kind === "full").length > 1;
  // A free learner sees the chooser as a subscriber does; Start is where the gate shows.
  const [gated, setGated] = useState(false);
  const rowLimit = useRowLimit(status);
  const blocked = option !== null && rowLimit(option) !== null;
  const pickedChoice = option && getPendingChoice(option, status);

  // A pick that can't start today, or waits on an exam choice, says so on its row and is never being prepared.
  const preparing =
    picked !== null && !blocked && picked === getPreparingKey({ status, view }) ? picked : null;

  useReadAgainWhile({ readAgain, waiting: preparing !== null });

  const start = () => {
    if (!option) {
      return;
    }

    if (view.access === "open") {
      onStart(option);
    } else {
      setGated(true);
    }
  };

  return (
    <ChooserLayout
      aside={view.lastMock && <ChooserLastMock mock={view.lastMock} resultHref={hrefs.mock} />}
      bar={bar}
      bottomBar={
        <ChooserBar
          busy={busy}
          choose={Boolean(pickedChoice)}
          disabled={!option || blocked}
          gated={gated}
          onStart={start}
          preparing={preparing}
          status={status}
          goalId={goalId}
          writing={{ read: readWriting, written: readAgain }}
        />
      }
    >
      <ChooserHeader
        detail={t("Your plan's mock exams stay as they are.")}
        title={t("An extra mock exam")}
      />

      <DetailContent>
        <MockOptionLists
          onPick={setPicked}
          picked={picked}
          rowLimit={rowLimit}
          severalDays={severalDays}
          view={view}
        />
      </DetailContent>
    </ChooserLayout>
  );
}
