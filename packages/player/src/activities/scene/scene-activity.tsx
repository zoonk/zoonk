"use client";

import { sceneLabels, sceneView } from "@zoonk/core/library/activities/templates/scene";
import { cn } from "@zoonk/ui/lib/utils";
import { ActivitySelectGridItem } from "../_components/activity-select-grid";
import { DrawingLayers } from "../_components/drawing-layers";
import { type ActivityRendererProps } from "../activity-renderer";
import { type Fields, type Frame, type View, choose, switched } from "./scene-frame";

function Drawing({
  picture,
  size,
}: {
  picture: View["drawings"][number] | undefined;
  size: string;
}) {
  if (!picture) {
    return null;
  }

  return (
    <svg
      className="w-full min-w-0 shrink"
      viewBox={`0 0 ${size}`}
      role="img"
      aria-label={picture.alt}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <DrawingLayers layers={picture.layers} />
    </svg>
  );
}

function Pick({
  text,
  active,
  locked,
  onPick,
  right,
}: {
  text: string | undefined;
  active: boolean;
  locked: boolean;
  onPick: () => void;
  right?: boolean;
}) {
  const result = right ? "correct" : "incorrect";

  return (
    <ActivitySelectGridItem
      className={cn(
        "relative min-w-0 flex-1 px-3",
        active &&
          right === undefined &&
          "before:absolute before:left-1.5 before:size-1.5 before:rounded-full before:bg-current",
        "font-medium **:data-[slot=line-marker]:absolute **:data-[slot=line-marker]:left-1 **:data-[slot=line-marker]:[&_svg]:size-3",
      )}
      isSelected={active}
      disabled={locked}
      onToggle={onPick}
      resultState={right === undefined ? null : result}
    >
      {text}
    </ActivitySelectGridItem>
  );
}

function People({
  fields,
  frame,
  drawings,
  locked,
  set,
  move,
  correct,
}: {
  fields: Fields;
  frame: Frame;
  drawings: View["drawings"];
  locked: boolean;
  set: (next: Frame) => void;
  move: (index: number, position: number) => void;
  correct?: number[];
}) {
  const { things, switches, labels = [] } = fields;
  const { positions, marked, rejected } = frame;

  return (
    <div className="flex flex-col gap-3">
      {things.map(({ name }, i) => (
        <div key={name} className="flex flex-col gap-2" role="group" aria-label={name}>
          <div className="mx-auto w-full max-w-44 sm:max-w-50">
            <Drawing picture={drawings[i]} size="240 164" />
          </div>
          <span aria-hidden="true" className="text-center text-sm font-medium wrap-anywhere">
            {name}
          </span>
          {positions[i] === "0" ? (
            <Pick
              text={switches[i]?.options[1]}
              active={false}
              locked={locked}
              onPick={() => move(i, 1)}
            />
          ) : (
            <div className="flex gap-2">
              {[true, false].map((yes) => {
                const active = yes ? marked.includes(i) : rejected.includes(i);

                return (
                  <Pick
                    key={String(yes)}
                    active={active}
                    locked={locked}
                    text={labels[yes ? 1 : 2]}
                    right={correct && active ? correct.includes(i) === yes : undefined}
                    onPick={() => set(choose(frame, i, yes))}
                  />
                );
              })}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
export function SceneActivity({
  content,
  answer,
  onAnswerChange,
  phase,
  readings,
  preview,
}: ActivityRendererProps<"scene">) {
  const fields = content.fields.labels
    ? content.fields
    : sceneView(content.fields, sceneLabels("pt"));

  const { things, switches, rounds, labels = [] } = fields;

  const frames = rounds.map(
    ({ start }, round) =>
      (answer?.kind === "scene" && answer.frames[round]) || {
        marked: [],
        none: false,
        positions: start,
        rejected: [],
        round,
      },
  );

  const locked = phase !== "answering" || Boolean(preview);

  return (
    <div className="mx-auto flex w-full max-w-sm flex-col gap-4">
      {frames.map((frame) => {
        const { round, positions, marked, none } = frame;
        const views = rounds[round]?.views ?? [];
        const view = views.find((entry) => entry.positions === positions);

        if (!view) {
          return null;
        }

        const outcome = readings?.kind === "scene" ? readings.outcomes[round] : undefined;
        const drawings = outcome?.drawings ?? view.drawings;

        const set = (next: Frame) =>
          onAnswerChange({ frames: frames.with(round, next), kind: "scene" });

        const move = (i: number, optionIndex: number) =>
          set(switched(frame, views, i, optionIndex));

        const selected = (i: number) => marked.includes(i);
        const key = round;

        if (switches[0]?.kind === "action") {
          return (
            <People
              key={key}
              {...{ correct: outcome?.correct, drawings, fields, frame, locked, move, set }}
            />
          );
        }

        const pick = (i: number) =>
          preview ? (
            <span className="text-muted-foreground min-w-0 flex-1 text-center text-sm" key={i}>
              {things[i]?.name}
            </span>
          ) : (
            <Pick
              key={things[i]?.name}
              text={things[i]?.name}
              active={selected(i)}
              locked={locked}
              right={outcome?.fair && selected(i) ? outcome.correct.includes(i) : undefined}
              onPick={() => set(choose(frame, i, true))}
            />
          );

        const distance = switches.find((control) => control.kind === "distance");
        const barrier = switches.findIndex((control) => control.kind === "barrier");

        return (
          <div className="flex flex-col gap-2" key={key}>
            {distance ? (
              <>
                <div className="text-muted-foreground grid grid-cols-3 text-center text-xs">
                  <span>{distance.options[0]}</span>
                  <span className="text-foreground font-medium">
                    {distance.options[Number(positions.at(-1))]}
                  </span>
                </div>
                {things.map(({ name }, i) => (
                  <div key={name} className="grid grid-cols-3 items-center gap-1">
                    <Drawing picture={view.references[i]} size="120 102" />
                    <Drawing picture={drawings[i]} size="120 102" />
                    {pick(i)}
                  </div>
                ))}
              </>
            ) : (
              <>
                <p className="text-muted-foreground text-xs">
                  {switches.map((control, i) => control.options[Number(positions[i])]).join(" · ")}
                </p>
                <div className="relative flex overflow-hidden rounded-xl bg-[#182532]">
                  {things.map(({ name }, i) => (
                    <Drawing key={name} picture={drawings[i]} size="140 120" />
                  ))}
                  {barrier !== -1 && (
                    <div
                      aria-hidden
                      className={cn(
                        "absolute inset-y-2 w-3 rounded bg-slate-200",
                        positions[barrier] === "0" ? "left-1/2 -translate-x-1/2" : "right-2",
                      )}
                    />
                  )}
                </div>
                <div className="flex gap-2">{things.map((_, i) => pick(i))}</div>
              </>
            )}

            {!preview && (
              <Pick
                text={labels[0]}
                active={none}
                locked={locked}
                right={none && outcome?.fair ? outcome.correct.length === 0 : undefined}
                onPick={() => set({ ...frame, marked: [], none: !none })}
              />
            )}
            {fields.timing === "observe" &&
              switches.map((control, i) => (
                <div key={control.label} className="flex flex-col gap-1.5">
                  <span className="text-muted-foreground text-xs">{control.label}</span>
                  <div className="flex gap-2">
                    {control.options.map((text, optionIndex) => {
                      const active = Number(positions[i]) === optionIndex;

                      return (
                        <Pick
                          key={text}
                          active={active}
                          locked={locked}
                          text={text}
                          right={
                            outcome &&
                            !outcome.fair &&
                            active &&
                            ((control.kind === "fan" && optionIndex === 1) ||
                              (control.kind === "distance" && optionIndex === 0))
                              ? false
                              : undefined
                          }
                          onPick={() => move(i, optionIndex)}
                        />
                      );
                    })}
                  </div>
                </div>
              ))}
          </div>
        );
      })}
    </div>
  );
}
