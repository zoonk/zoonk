"use client";

import { FACE_STEP, FaceWall, FaceWallMore } from "@zoonk/learn/_components/face-wall";
import { useExtracted } from "next-intl";
import { useState } from "react";

/** From a narrow phone to a very wide screen. */
const FEWEST = 3;
const MOST = 24;

const SLOT = "face-line";

/** The wall's own margins, which let its first face stand on the page's edge. */
const BLEED = 24;

/**
 * However many fit, the last of them is how many more there are. Which one shows is for the browser to say, so
 * nothing moves once scripts run.
 */
function getLineCss(): string {
  const fits = Array.from({ length: MOST - FEWEST + 1 }, (_, index) => index + FEWEST);
  const line = `[data-slot="${SLOT}"]`;

  const rules = fits.map((count) => {
    const from = count === FEWEST ? 0 : count * FACE_STEP - BLEED;
    const to = count === MOST ? "" : ` and (width < ${(count + 1) * FACE_STEP - BLEED}px)`;
    const more = `[data-fits="${count}"]`;

    return `@container (width >= ${from}px)${to}{${line} ${more}{display:flex}${line} ul:has(>${more})>li:nth-child(n+${count}):not(${more}){display:none}}`;
  });

  return `${line} [data-fits]{display:none}${rules.join("")}`;
}

const LINE_CSS = getLineCss();

/** A `FaceWall` of one line, and a press for the rest. */
export function FaceLine({
  children,
  total,
}: {
  children: React.ReactNode;
  /** How many faces they are. */
  total: number;
}) {
  const t = useExtracted();
  const [isWhole, setIsWhole] = useState(false);

  if (isWhole) {
    return <FaceWall>{children}</FaceWall>;
  }

  const fits = Array.from({ length: MOST - FEWEST + 1 }, (_, index) => index + FEWEST).filter(
    (count) => count < total,
  );

  return (
    <div data-slot={SLOT} style={{ containerType: "inline-size" }}>
      <style href={SLOT} precedence="default">
        {LINE_CSS}
      </style>
      <FaceWall>
        {children}
        {fits.map((count) => (
          <FaceWallMore
            count={total - count + 1}
            data-fits={count}
            key={count}
            label={t({
              description:
                "Read aloud: a button after the first faces of a row of people. Shows the others.",
              message: "Show {count, plural, one {# more person} other {# more people}}",
              values: { count: total - count + 1 },
            })}
            onClick={() => setIsWhole(true)}
          />
        ))}
      </FaceWall>
    </div>
  );
}
