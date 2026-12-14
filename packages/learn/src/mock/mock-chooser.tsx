"use client";

import { type MockOptionView, type MockOptionsView } from "@zoonk/core/exams/mocks/mock-contract";
import { ClockIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type ReactNode, useEffect, useEffectEvent, useState } from "react";
import { ChoiceRows } from "../_components/choice-rows";
import { DetailContent } from "../_components/detail-page";
import { PageSectionTitle } from "../_components/page";
import { daysBetween, useFormatIsoDate, useIsoToday } from "../_utils/iso-date";
import { useChoiceLine } from "../writing/writing-choice";
import { useGradingReturnsLine } from "../writing/writing-labels";
import { DurationBar } from "./duration-bar";
import { ChooserLastMock } from "./mock-chooser-last-mock";
import { ChooserBar, ChooserHeader, ChooserLayout } from "./mock-chooser-page";
import { type MockChooserStatus, getMockOptionKey, getPreparingKey } from "./mock-chooser-parts";
import {
  getExamTests,
  useMockOptionDetail,
  useMockOptionName,
  useOptionSubjects,
} from "./mock-option-labels";
import { OptionSize } from "./mock-option-parts";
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
    option.kind === "written" ||
    (option.kind === "full" &&
      (option.written.length > 0 || (option.sections ?? []).some(({ kind }) => kind === "written")))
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
  const today = useIsoToday();
  const date = useFormatIsoDate();
  const t = useExtracted();

  return function rowLimit(option: MockOptionView) {
    const choiceGroups = getPendingChoice(option, status);

    if (choiceGroups) {
      return { note: choiceLine(choiceGroups) };
    }

    if (status.kind !== "writingUsedUp" || !hasWrittenTest(option)) {
      return null;
    }

    const day =
      daysBetween(today, status.returnsOn) <= 1
        ? t("Tomorrow")
        : date(status.returnsOn, "sentence");

    return {
      marks: (
        <span className="text-muted-foreground inline-flex items-center gap-1 text-sm font-normal">
          <ClockIcon aria-hidden="true" className="size-4 shrink-0" />
          {day}
        </span>
      ),
    };
  };
}

function useMockChoices({
  longest,
  options,
  rowLimit,
  severalDays,
  tests = 0,
}: {
  longest: number;
  options: readonly MockOptionView[];
  rowLimit: ReturnType<typeof useRowLimit>;
  severalDays: boolean;
  tests?: number;
}) {
  const name = useMockOptionName();
  const detail = useMockOptionDetail();
  const subjects = useOptionSubjects();

  return options.map((option) => ({
    description:
      [detail(option, severalDays), subjects(option)].filter(Boolean).join(" · ") || undefined,
    figure: <DurationBar className="mt-2.5 mb-1" longest={longest} minutes={option.minutes} />,
    label: name({ option, severalDays, tests }),
    ...rowLimit(option),
    trailing: <OptionSize option={option} />,
    value: getMockOptionKey(option),
  }));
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

/** The exam, or each of its tests and all of them, then one subject at a time. */
function MockOptionLists({
  onPick,
  options,
  picked,
  rowLimit,
  severalDays,
}: {
  onPick: (key: string) => void;
  options: readonly MockOptionView[];
  picked: string | null;
  rowLimit: ReturnType<typeof useRowLimit>;
  severalDays: boolean;
}) {
  const t = useExtracted();
  const tests = severalDays ? 0 : getExamTests(options);
  const exam = options.filter(({ kind }) => kind !== "area");
  const rest = options.filter(({ kind }) => kind === "area");
  const longest = Math.max(...options.map((option) => option.minutes));
  const shared = { longest, rowLimit, severalDays };
  const examChoices = useMockChoices({ ...shared, options: exam, tests });
  const restChoices = useMockChoices({ ...shared, options: rest });

  const examTitle =
    tests > 1
      ? t("{count, plural, other {Your exam has # tests}}", { count: tests })
      : t("The exam");

  const restTitle = t("One subject");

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
  const gradingReturns = useGradingReturnsLine();
  const { options } = view;
  const [picked, setPicked] = useState<string | null>(null);
  const option = options.find((candidate) => getMockOptionKey(candidate) === picked) ?? null;
  const severalDays = options.filter((candidate) => candidate.kind === "full").length > 1;
  // A free learner sees the chooser as a subscriber does; Start is where the gate shows.
  const [gated, setGated] = useState(false);
  const rowLimit = useRowLimit(status);
  const pickedChoice = option && getPendingChoice(option, status);

  const refusal =
    option && !pickedChoice && status.kind === "writingUsedUp" && hasWrittenTest(option)
      ? gradingReturns(status.returnsOn)
      : null;

  const blocked = Boolean(pickedChoice || refusal);

  const preparing =
    picked !== null && !blocked && picked === getPreparingKey({ status, view }) ? picked : null;

  useReadAgainWhile({ readAgain, waiting: preparing !== null });

  const start = () => {
    if (!option || blocked || busy) {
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
          refusal={refusal}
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
      <ChooserHeader title={t("Mock exams")} />

      <DetailContent>
        <MockOptionLists
          onPick={(key) => {
            if (!busy) {
              setPicked(key);
            }
          }}
          options={options}
          picked={picked}
          rowLimit={rowLimit}
          severalDays={severalDays}
        />
      </DetailContent>
    </ChooserLayout>
  );
}
