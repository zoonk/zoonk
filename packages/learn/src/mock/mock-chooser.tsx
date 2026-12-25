"use client";

import { type MockOptionView, type MockOptionsView } from "@zoonk/core/exams/mocks/mock-contract";
import { daysBetweenIsoDays } from "@zoonk/utils/calendar-day";
import { ClockIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type ReactNode, useEffect, useEffectEvent, useState } from "react";
import { DetailContent } from "../_components/detail-page";
import { PageSectionTitle } from "../_components/page";
import { useFormatIsoDate, useIsoToday } from "../_utils/iso-date";
import { useGradingReturnsLine } from "../writing/writing-labels";
import { ChooserLastMock } from "./mock-chooser-last-mock";
import { ChooserBar, ChooserHeader, ChooserLayout } from "./mock-chooser-page";
import { type MockChooserStatus, getMockOptionKey, getPreparingKey } from "./mock-chooser-parts";
import {
  getExamTests,
  useMockOptionDay,
  useMockOptionName,
  useMockOptionSize,
} from "./mock-option-labels";
import { type MockTile, MockTiles } from "./mock-option-tiles";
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

/** A written test that used the day's gradings shows when they come back, on its own tile. */
function useTileLimit(status: MockChooserStatus) {
  const today = useIsoToday();
  const date = useFormatIsoDate();
  const t = useExtracted();

  return function tileLimit(option: MockOptionView) {
    if (
      status.kind !== "writingUsedUp" ||
      !hasWrittenTest(option) ||
      getPendingChoice(option, status)
    ) {
      return null;
    }

    const day =
      daysBetweenIsoDays({ from: today, to: status.returnsOn }) <= 1
        ? t("Tomorrow")
        : date(status.returnsOn, "sentence");

    return (
      <span className="text-muted-foreground inline-flex items-center gap-1 text-xs">
        <ClockIcon aria-hidden="true" className="size-3.5 shrink-0" />
        {day}
      </span>
    );
  };
}

function useMockTiles({
  options,
  severalDays,
  tests = 0,
  tileLimit,
}: {
  options: readonly MockOptionView[];
  severalDays: boolean;
  tests?: number;
  tileLimit: ReturnType<typeof useTileLimit>;
}): MockTile[] {
  const name = useMockOptionName();
  const day = useMockOptionDay();

  return options.map((option) => ({
    day: day(option, severalDays),
    label: name({ option, severalDays, tests }),
    lastPercent: option.lastPercent,
    marks: tileLimit(option),
    scored: option.questions > 0,
    value: getMockOptionKey(option),
  }));
}

function OptionGroup({
  id,
  label,
  onPick,
  picked,
  spanLast,
  tiles,
  title,
}: {
  id: string;
  label: string;
  onPick: (key: string) => void;
  picked: string | null;
  spanLast?: boolean;
  tiles: readonly MockTile[];
  title: string | null;
}) {
  if (tiles.length === 0) {
    return null;
  }

  return (
    <section aria-labelledby={title ? id : undefined} className="flex flex-col gap-3">
      {title && <PageSectionTitle id={id}>{title}</PageSectionTitle>}
      <MockTiles
        label={label}
        onChange={onPick}
        spanLast={spanLast}
        tiles={tiles}
        value={tiles.some((tile) => tile.value === picked) ? picked : null}
      />
    </section>
  );
}

/** The exam, or each of its tests and all of them, then one subject at a time. */
function MockOptionLists({
  onPick,
  options,
  picked,
  severalDays,
  tileLimit,
}: {
  onPick: (key: string) => void;
  options: readonly MockOptionView[];
  picked: string | null;
  severalDays: boolean;
  tileLimit: ReturnType<typeof useTileLimit>;
}) {
  const t = useExtracted();
  const tests = severalDays ? 0 : getExamTests(options);
  const exam = options.filter(({ kind }) => kind !== "area");
  const rest = options.filter(({ kind }) => kind === "area");
  const examTiles = useMockTiles({ options: exam, severalDays, tests, tileLimit });
  const restTiles = useMockTiles({ options: rest, severalDays, tileLimit });

  const examTitle = t("The exam");

  const restTitle = t("One subject");

  return (
    <div className="flex flex-col gap-6">
      <OptionGroup
        id="mock-exam-title"
        label={examTitle}
        onPick={onPick}
        picked={picked}
        spanLast
        tiles={examTiles}
        title={restTiles.length > 0 || tests > 1 ? examTitle : null}
      />
      <OptionGroup
        id="mock-subjects-title"
        label={restTitle}
        onPick={onPick}
        picked={picked}
        tiles={restTiles}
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
  const tileLimit = useTileLimit(status);
  const size = useMockOptionSize();
  const name = useMockOptionName();
  const tests = severalDays ? 0 : getExamTests(options);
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
          choose={pickedChoice}
          refusal={refusal}
          size={option && `${name({ option, severalDays, tests })} · ${size(option)}`}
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
          severalDays={severalDays}
          tileLimit={tileLimit}
        />
      </DetailContent>
    </ChooserLayout>
  );
}
