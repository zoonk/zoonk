"use client";

import { type Scale } from "@zoonk/core/schools/places/place-schema";
import { type Results } from "@zoonk/core/schools/results/see-results";
import { SquareReadout } from "./square-readout";
import { useComparedText } from "./use-change-text";

/** A square's number, with the term before and what it was then. */
export function ComparedReadout({
  before,
  cell,
  scale,
}: {
  /** The name of the term before. */
  before: string;
  cell: Results["cells"][number];
  scale: Scale | null;
}) {
  const { now, was } = useComparedText()(cell, scale);
  return <SquareReadout under={was && `${before}: ${was}`} value={now} />;
}
