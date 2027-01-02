"use client";

import { readName } from "@zoonk/core/schools/places/read-name";
import { type WritingPoint } from "@zoonk/core/schools/results/read-points";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useFormatShare } from "@zoonk/learn/_utils/percent";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { useExtracted } from "next-intl";
import { getTint } from "../writing/level-tint";
import { PointHeading } from "../writing/point-heading";
import { StageSample, useStageName } from "../writing/stage-sample";
import { useKindNames } from "../writing/use-kind-names";

const PERCENT = 100;

/** How a child writes at each stage, the furthest first, and what part of the grade does. */
function StageShares({
  languages,
  levels,
  stages,
}: {
  languages: string[];
  levels: readonly number[];
  stages: NonNullable<WritingPoint["stages"]>;
}) {
  const nameOf = useStageName(languages);
  const toShare = useFormatShare();

  return (
    <ul className="grid grid-cols-[auto_1fr_auto] items-center gap-x-4 gap-y-3">
      {stages
        .map((stage, index) => ({ share: (levels[index] ?? 0) / PERCENT, stage }))
        .toReversed()
        .map(({ share, stage }) => (
          <li className="contents" key={nameOf(stage)}>
            <StageSample className="text-xl" name={nameOf(stage)} stage={stage} />
            <Meter as="span">
              <MeterFill as="span" share={share} />
            </Meter>
            <span className="text-muted-foreground text-end font-mono text-sm tabular-nums">
              {toShare(share)}
            </span>
          </li>
        ))}
    </ul>
  );
}

/** How a grade writes: for each point, what part of it stands at each step, the lowest first. Never an average. */
export function WritingPoints({
  languages,
  points,
}: {
  languages: string[];
  points: readonly WritingPoint[];
}) {
  const t = useExtracted();
  const language = useAppLocale();
  const kinds = useKindNames();
  const toShare = useFormatShare();

  const say = ({ name }: WritingPoint) => (name ? readName({ language, languages, name }) : "");

  const isTwice = (point: WritingPoint) =>
    points.some((other) => other !== point && say(other) === say(point));

  if (points.length === 0) {
    return null;
  }

  return (
    <PageSection className="gap-4">
      <PageSectionTitle>
        {t({
          description: "Over how the students of a grade write, in a school's results.",
          message: "Writing",
        })}
      </PageSectionTitle>
      <ul className="flex flex-col gap-6">
        {points.map((point) => (
          <li className="flex flex-col gap-2" key={point.key}>
            <PointHeading as="h3" up={point.up}>
              {say(point) ||
                t({
                  description:
                    "Over a bar with how children who are learning to write do it now, from marks to whole words.",
                  message: "Learning to write",
                })}
              {point.kind && isTwice(point) && (
                <span className="text-muted-foreground ms-2 text-sm">{kinds[point.kind]}</span>
              )}
            </PointHeading>
            {point.stages ? (
              <StageShares languages={languages} levels={point.levels} stages={point.stages} />
            ) : (
              <span className="flex h-8 gap-0.5">
                {point.levels.map(
                  (share, index) =>
                    share > 0 && (
                      <span
                        className="rounded-md forced-color-adjust-none first:rounded-s-xl last:rounded-e-xl"
                        // oxlint-disable-next-line react/no-array-index-key -- Each part is its step's place in the bar.
                        key={index}
                        style={{ background: getTint(index, point.levels.length), flex: share }}
                      >
                        <span className="sr-only">
                          {t({
                            description:
                              "One part of a bar: what share of a grade's students write at this step, the first one the lowest.",
                            message: "Step {step, number} of {all, number}: {share}",
                            values: {
                              all: point.levels.length,
                              share: toShare(share / PERCENT),
                              step: index + 1,
                            },
                          })}
                        </span>
                      </span>
                    ),
                )}
              </span>
            )}
          </li>
        ))}
      </ul>
    </PageSection>
  );
}
