"use client";

import { getSubjectPicture } from "@/components/look/kind-stickers";
import { type LessonIcon } from "@zoonk/core/library/icons/lesson-icon-contract";
import { PictureCard, PictureCards } from "@zoonk/learn/_components/picture-card";
import { useFormatShare } from "@zoonk/learn/_utils/percent";
import { isLow } from "./low";

export type SkillShare = {
  /** By how much it moved, as "+3". */
  change?: string;
  href?: string;
  id: string;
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
  const toShare = useFormatShare();

  return (
    <PictureCards data-slot="skill-cards">
      {skills.map(({ change, href, id, name, picture, share }) => (
        <PictureCard
          ground={isLow(share) ? "attention" : "neutral"}
          key={id}
          open={href ? { href } : undefined}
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
