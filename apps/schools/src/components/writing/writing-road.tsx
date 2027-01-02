"use client";

import { type WritingRoad as Road } from "@zoonk/core/schools/writing/see-writing-road";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { SwitchSettingRow } from "@zoonk/learn/_components/setting-rows";
import { useFormatIsoDate } from "@zoonk/learn/_utils/iso-date";
import { cn } from "@zoonk/ui/lib/utils";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useOptimistic, useState, useTransition } from "react";
import { WorkFiles, WorkTiles } from "../work/work-files";
import { showStagesAction } from "./early-actions";
import { StageSample, useStageName } from "./stage-sample";

/** What a phone has room for at a finger's width. */
const MOST_CHECKS = 6;
const ROW_REM = 2.75;
const MIDDLE = 0.5;

type Check = Road["checks"][number];

function FamilySwitch({ check, classSubjectId }: { check: Check; classSubjectId: string }) {
  const t = useExtracted();
  const failed = useChangeSaveFailed();
  const [isShown, setIsShown] = useOptimistic(check.isShown);
  const [, startSaving] = useTransition();

  const change = (next: boolean) =>
    startSaving(async () => {
      setIsShown(next);

      const { data: saved } = await safeAsync(() =>
        showStagesAction({ classSubjectId, isShown: next, workIds: [check.workId] }),
      );

      if (!saved) {
        failed();
      }
    });

  return (
    <ListGroup>
      <SwitchSettingRow
        checked={isShown}
        label={t({
          description:
            "A switch: whether a child's family can see the page they wrote, with what they can do now.",
          message: "Their family can see it",
        })}
        onCheckedChange={change}
      />
    </ListGroup>
  );
}

function CheckDot({
  isOpen,
  label,
  onPress,
  top,
}: {
  isOpen: boolean;
  label: string;
  onPress: () => void;
  top: string;
}) {
  return (
    <button
      aria-label={label}
      aria-pressed={isOpen}
      className="focus-visible:ring-ring/50 absolute inset-x-0 mx-auto flex size-11 items-center justify-center rounded-full outline-none focus-visible:ring-[3px]"
      onClick={onPress}
      style={{ top }}
      type="button"
    >
      <span
        aria-hidden="true"
        className={cn(
          "bg-success ring-background size-4 rounded-full ring-4 forced-color-adjust-none",
          isOpen && "outline-success outline-2 outline-offset-4",
        )}
      />
    </button>
  );
}

/** Each check as a dot on the stages, the first one first. A press opens its page. */
export function WritingRoad({ road: { checks, classSubjectId, mayShow, stages } }: { road: Road }) {
  const t = useExtracted();
  const nameOf = useStageName([]);
  const formatDate = useFormatIsoDate();
  const shown = checks.slice(-MOST_CHECKS);
  const [openId, setOpenId] = useState(shown.at(-1)?.workId);
  const open = shown.find(({ workId }) => workId === openId) ?? shown.at(-1);
  const rows = stages.toReversed();

  const sayStage = ({ stageKey }: Check) => {
    const stage = stages.find(({ key }) => key === stageKey);
    return stage ? nameOf(stage) : "";
  };

  const rowOf = ({ stageKey }: Check) => rows.findIndex(({ key }) => key === stageKey);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex gap-4">
        <ul className="flex shrink-0 flex-col">
          {rows.map((stage) => (
            <li className="flex items-center" key={stage.key} style={{ height: `${ROW_REM}rem` }}>
              <StageSample className="text-base" name={nameOf(stage)} stage={stage} />
            </li>
          ))}
        </ul>
        <div className="relative min-w-0 flex-1" style={{ height: `${rows.length * ROW_REM}rem` }}>
          {rows.map(({ key }, index) => (
            <span
              aria-hidden="true"
              className="absolute inset-x-0 border-t border-dashed"
              key={key}
              style={{ top: `${(index + MIDDLE) * ROW_REM}rem` }}
            />
          ))}
          <svg
            aria-hidden="true"
            className="absolute inset-0 size-full rtl:-scale-x-100"
            preserveAspectRatio="none"
            viewBox={`0 0 ${shown.length} ${rows.length}`}
          >
            <polyline
              className="stroke-success fill-none"
              points={shown
                .map((check, index) => `${index + MIDDLE},${rowOf(check) + MIDDLE}`)
                .join(" ")}
              strokeWidth={2}
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          <ol className="absolute inset-0 flex">
            {shown.map((check) => (
              <li className="relative min-w-0 flex-1" key={check.workId}>
                <CheckDot
                  isOpen={check === open}
                  label={t({
                    description: "One check of how a child writes: its day and the stage.",
                    message: "{day}: {stage}",
                    values: { day: formatDate(check.day), stage: sayStage(check) },
                  })}
                  onPress={() => setOpenId(check.workId)}
                  top={`${rowOf(check) * ROW_REM}rem`}
                />
              </li>
            ))}
          </ol>
        </div>
      </div>
      {open && (
        <>
          <p className="text-sm font-medium">{formatDate(open.day)}</p>
          {open.photo && (
            <WorkTiles>
              <WorkFiles
                files={[{ kind: "photo", name: open.photo.name }]}
                workId={open.photo.workId}
              />
            </WorkTiles>
          )}
          {mayShow && open.workId === shown.at(-1)?.workId && (
            <FamilySwitch check={open} classSubjectId={classSubjectId} />
          )}
        </>
      )}
    </div>
  );
}
