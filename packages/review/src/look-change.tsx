"use client";

import {
  type LookSampleWords,
  type ReviewItem,
} from "@zoonk/core/brands/changes/get-brand-change-review";
import { drawLook } from "@zoonk/core/brands/look/draw-look";
import { LessonCoverPicture } from "@zoonk/player/lesson/_components/lesson-cover-picture";
import { Toggle } from "@zoonk/ui/components/toggle";
import { PageSample } from "@zoonk/ui/patterns/company-page/page-sample";
import { MoonIcon } from "lucide-react";
import { useState } from "react";

const COVER_WIDTH = 24;

export type LookItem = Extract<ReviewItem, { kind: "look" }>;
type Side = { label: string; said: string };

function toLesson({ lesson }: LookSampleWords) {
  return (
    lesson && {
      cover: <LessonCoverPicture className="size-6" cover={lesson.cover} width={COVER_WIDTH} />,
      title: lesson.title,
    }
  );
}

/** The company's page in small as it will be, above how it is. */
export function LookChange({
  action,
  after,
  before,
  dark,
  item: { fonts, sample, ...looks },
}: {
  /** The sample's button. */
  action: string;
  after: Side;
  before: Side;
  /** Names what turns both to their dark colors. */
  dark: string;
  item: LookItem;
}) {
  const [isDark, setIsDark] = useState(false);
  const hasDark = Boolean(looks.after?.dark ?? looks.before?.dark);

  const draw = (look: LookItem["after"], said: string) => (
    <PageSample
      action={action}
      label={said}
      lesson={toLesson(sample)}
      look={look && drawLook({ fonts, look, reader: "team" })}
      scheme={isDark ? "dark" : "light"}
      title={sample.title}
    />
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <div className="flex min-h-9 items-center justify-between gap-4">
          <h3 className="text-sm font-medium">{after.label}</h3>
          {hasDark && (
            <Toggle aria-label={dark} onPressedChange={setIsDark} pressed={isDark}>
              <MoonIcon aria-hidden="true" />
            </Toggle>
          )}
        </div>
        {draw(looks.after, after.said)}
      </div>
      <div className="flex flex-col gap-3">
        <h3 className="text-muted-foreground text-sm">{before.label}</h3>
        {draw(looks.before, before.said)}
      </div>
    </div>
  );
}
