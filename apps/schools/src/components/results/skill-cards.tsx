"use client";

import { getSubjectPicture } from "@/components/look/kind-stickers";
import { type LessonIcon } from "@zoonk/core/library/icons/lesson-icon-contract";
import { PictureCard, PictureCards } from "@zoonk/learn/_components/picture-card";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { useFormatShare } from "@zoonk/learn/_utils/percent";
import { useExtracted } from "next-intl";
import { isLow } from "./low";

export type SkillShare = {
  /** By how much it moved, as "+3". */
  change?: string;
  href?: string;
  id: string;
  /** Nobody needs help with it, so it has its check and opens nothing. */
  isFine?: boolean;
  name: string;
  picture: LessonIcon | null;
  share: number;
};

/** What a grade was asked, each by its picture and how many got it right. What needs help is in amber. */
export function SkillCards({
  skills,
  subjectKey,
}: {
  skills: readonly SkillShare[];
  subjectKey: string;
}) {
  const t = useExtracted();
  const toShare = useFormatShare();

  return (
    <PictureCards data-slot="skill-cards">
      {skills.map(({ change, href, id, isFine = false, name, picture, share }) => (
        <PictureCard
          ground={isLow(share) && !isFine ? "attention" : "neutral"}
          key={id}
          mark={
            isFine && (
              <>
                <DoneMark />
                <span className="sr-only">
                  {t({
                    description: "Of a skill every student of a grade answered well enough.",
                    message: "Everyone got more than half right",
                  })}
                </span>
              </>
            )
          }
          open={href && !isFine ? { href } : undefined}
          picture={picture ?? getSubjectPicture({ subjectKey })}
          title={name}
        >
          <span className="text-foreground text-base font-semibold tabular-nums">
            {toShare(share)}
          </span>
          {change && <span className="tabular-nums">{change}</span>}
        </PictureCard>
      ))}
    </PictureCards>
  );
}
