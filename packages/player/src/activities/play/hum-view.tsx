"use client";

import { AudioLinesIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { PlayStageBody, PlayStageFrame } from "./play-stage";

const RADIUS = 46;

/** The learner's own easy note sets the key for the songs that follow. */
export function HumView({ share }: { share: number }) {
  const t = useExtracted();

  return (
    <PlayStageFrame>
      <PlayStageBody className="flex-col">
        <div className="relative grid size-[min(60cqi,45cqb,20rem)] place-items-center">
          <svg
            aria-hidden="true"
            className="absolute inset-0 -rotate-90"
            fill="none"
            viewBox="0 0 100 100"
          >
            <circle className="stroke-surface-3" cx="50" cy="50" r={RADIUS} strokeWidth="6" />
            <circle
              className="stroke-success"
              cx="50"
              cy="50"
              opacity={share > 0 ? 1 : 0}
              pathLength="1"
              r={RADIUS}
              strokeDasharray={`${share} 1`}
              strokeLinecap="round"
              strokeWidth="6"
            />
          </svg>
          <AudioLinesIcon aria-hidden="true" className="size-1/3" />
        </div>
        <p className="text-title text-center text-balance">{t("Hum a note that feels easy")}</p>
      </PlayStageBody>
    </PlayStageFrame>
  );
}
