"use client";

import { type LessonIcon } from "@zoonk/core/library/icons/lesson-icon-contract";
import { PageSection, PageSectionHeader, PageSectionTitle } from "@zoonk/learn/_components/page";
import { PictureCard, PictureCards } from "@zoonk/learn/_components/picture-card";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { SkillCodes } from "./skill-codes";

/** Two rows on a computer. A unit with more says how many, and opens them all. */
const MOST = 8;

type ShelfTopic = {
  /** What the official curriculum calls it, which is how a teacher looks it up. */
  code: string | null;
  href: string;
  id: string;
  isTaught: boolean;
  /** Nobody wrote it yet, so it's a line drawing. */
  isWritten: boolean;
  /** The language its name is in. */
  language?: string;
  picture: LessonIcon;
  title: string;
};

export type ShelfUnit = { name: string | null; topics: ShelfTopic[] };

function Unit({ language, name, topics }: ShelfUnit & { language?: string }) {
  const t = useExtracted();
  const [isWhole, setIsWhole] = useState(false);
  const shown = isWhole ? topics : topics.slice(0, MOST);

  return (
    <PageSection>
      {(name || shown.length < topics.length) && (
        <PageSectionHeader>
          <PageSectionTitle>{name && <span lang={language}>{name}</span>}</PageSectionTitle>
          {shown.length < topics.length && (
            <Button edge="end" onClick={() => setIsWhole(true)} size="sm" variant="ghost">
              {t({
                description:
                  "On a button. Shows every topic of a unit. {count} is how many there are.",
                message: "All {count, number}",
                values: { count: topics.length },
              })}
            </Button>
          )}
        </PageSectionHeader>
      )}
      <PictureCards>
        {shown.map(({ code, href, id, isTaught, isWritten, picture, title }) => {
          const rest = isWritten ? "ready" : "waiting";

          return (
            <PictureCard
              key={id}
              open={{ href }}
              picture={picture}
              state={isTaught ? "done" : rest}
              title={<span lang={language}>{title}</span>}
            >
              {code && <SkillCodes className="justify-center" codes={[{ code }]} />}
            </PictureCard>
          );
        })}
      </PictureCards>
    </PageSection>
  );
}

/** Topics as shelves, in their curriculum's order: a check on what a class had, a drawing for what isn't written. */
export function TopicUnits({
  language,
  units,
}: {
  /** What the curriculum is written in. */
  language?: string;
  units: readonly ShelfUnit[];
}) {
  return units.map(({ name, topics }) => (
    <Unit key={topics[0]?.id} language={language} name={name} topics={topics} />
  ));
}
