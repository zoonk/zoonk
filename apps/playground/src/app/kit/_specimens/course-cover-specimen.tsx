"use client";

import { CourseChip, CourseCover, CourseShelf } from "@zoonk/learn/_components/course-cover";
import { type Ground } from "@zoonk/learn/_components/ground";
import { PeopleMeter } from "@zoonk/learn/_components/people-meter";
import { FaceStack } from "@zoonk/learn/_components/person-face";
import { LearnProvider } from "@zoonk/learn/learn-provider";
import { type StickerName, getSticker } from "@zoonk/learn/stickers/stickers";
import { FRAME_GUTTER_CLASS } from "@zoonk/ui/components/frame-gutter-class";
import { cn } from "@zoonk/ui/lib/utils";
import { ShieldCheckIcon, UsersRoundIcon } from "lucide-react";
import { ADAPTERS } from "../../design/moments/celebration-specimens";
import { PEOPLE } from "./people-fixtures";

type Course = {
  foot: React.ReactNode;
  isDraft?: boolean;
  isRequired?: boolean;
  sticker: StickerName | null;
  title: string;
};

const DAY_CLASS = "font-mono";

const ANYONE = (
  <span className="flex items-center gap-1.5">
    <UsersRoundIcon aria-hidden="true" className="size-3.5" />
    Anyone
  </span>
);

function meter(props: React.ComponentProps<typeof PeopleMeter> & { day: string }) {
  const { day, ...count } = props;

  return (
    <>
      <PeopleMeter {...count} />
      <span className={DAY_CLASS}>{day}</span>
    </>
  );
}

const COURSES: readonly Course[] = [
  {
    foot: "3 lessons",
    isDraft: true,
    sticker: "box",
    title: "Pack a glass table so it never breaks",
  },
  { foot: "2 lessons", isDraft: true, sticker: "map", title: "When a delivery moves" },
  {
    foot: meter({ day: "Wed", done: 1, total: 6, underWay: 2 }),
    sticker: "receipt",
    title: "Refunds after 30 days",
  },
  {
    foot: meter({ day: "Mon", done: 4, total: 5 }),
    sticker: "headphones",
    title: "How we answer customers",
  },
  {
    foot: <FaceStack people={PEOPLE.slice(0, 2)} size={20} />,
    sticker: "name tag",
    title: "First month in Support",
  },
  { foot: ANYONE, sticker: "market stall", title: "Closing the shop" },
  { foot: ANYONE, sticker: "bar chart", title: "Excel for the shops" },
  {
    foot: meter({ day: "Jun 9", done: 2, total: 3 }),
    isRequired: true,
    sticker: "toolbox",
    title: "Safe lifting",
  },
  {
    foot: meter({ day: "Jan 7", done: 5, total: 13 }),
    isRequired: true,
    sticker: "balance scale",
    title: "Sexual harassment at work",
  },
  { foot: ANYONE, sticker: null, title: "No picture yet" },
];

const GERMAN: readonly Course[] = [
  {
    foot: meter({ day: "31. Dez.", done: 5, total: 13 }),
    sticker: "fire extinguisher",
    title: "Brandschutzunterweisung für Lagermitarbeiterinnen und Lagermitarbeiter",
  },
  {
    foot: "3 Lektionen",
    isDraft: true,
    sticker: "forklift",
    title: "Flurförderzeugführerscheinverlängerung",
  },
  {
    foot: meter({ day: "Mo.", done: 2, total: 8, underWay: 4 }),
    isRequired: true,
    sticker: "hard hat",
    title: "Arbeitsschutz",
  },
];

const SIXTY = 60;
const FEW = 3;
const FINCH: Ground = { company: "#1f6b52" };

function pickCourses(state: string): readonly Course[] {
  if (state === "sixty") {
    return Array.from({ length: SIXTY }, (_, index) => COURSES[index % COURSES.length]).flatMap(
      (course) => course ?? [],
    );
  }

  return state === "german" ? GERMAN : COURSES.slice(0, state === "three" ? FEW : undefined);
}

function getCourses(state: string): readonly (Course & { id: string })[] {
  return pickCourses(state).map((course, index) => ({ ...course, id: `course-${index}` }));
}

export function CourseCoverSpecimen({ state }: { state: string }) {
  return (
    <LearnProvider adapters={ADAPTERS}>
      <div
        className={cn("px-(--page-gutter) py-6", FRAME_GUTTER_CLASS)}
        lang={state === "german" ? "de" : undefined}
      >
        <CourseShelf>
          {getCourses(state).map(({ foot, id, isDraft, isRequired, sticker, title }) => (
            <CourseCover
              chip={isDraft && <CourseChip>{state === "german" ? "Entwurf" : "Draft"}</CourseChip>}
              ground={isRequired ? "neutral" : FINCH}
              isDraft={isDraft}
              key={id}
              mark={isRequired && <ShieldCheckIcon aria-label="Required" className="size-4" />}
              open={{ href: "#course" }}
              picture={sticker && getSticker(sticker)}
              title={title}
            >
              {foot}
            </CourseCover>
          ))}
        </CourseShelf>
      </div>
    </LearnProvider>
  );
}
