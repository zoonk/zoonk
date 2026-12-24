"use client";

import { type AcademyCourse } from "@zoonk/core/brands/academy/get-academy";
import { type HomeCard } from "@zoonk/core/brands/numbers/home-cards";
import { CoursePicture } from "@zoonk/learner-web/company/course-card";
import { buttonVariants } from "@zoonk/ui/components/button";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon, PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useDashboard } from "./dashboard-context";

/** What a picture is drawn from: the company's own courses. */
export type HomePictureCourse = Pick<AcademyCourse, "id" | "imageUrl" | "lessons" | "title">;

const SHARES = { few: 0.28, most: 0.82, some: 0.55 };
const PANEL_CLASS = "bg-background rounded-2xl px-4 py-3.5 text-sm shadow-xs";

/** How far people got in each course, some less than others. */
function StuckPicture({ courses }: { courses: readonly HomePictureCourse[] }) {
  const color = useDashboard()?.company.color ?? null;

  return (
    <div className="flex w-full flex-col gap-4">
      {[SHARES.most, SHARES.some, SHARES.few].map((share, index) => (
        <div className="flex items-center gap-3" key={share}>
          <CoursePicture
            className="size-9 rounded-lg"
            color={color}
            imageUrl={courses[index]?.imageUrl ?? null}
          />
          <Meter className="bg-background h-2 flex-1">
            <MeterFill className="bg-success" share={share} />
          </Meter>
        </div>
      ))}
    </div>
  );
}

/** Someone asks their own AI, and what it made waits for them. */
function AiPicture() {
  const t = useExtracted();

  return (
    <div className="flex w-full flex-col gap-3">
      <span className="bg-foreground text-background self-end rounded-2xl rounded-ee-sm px-4 py-2.5 text-sm">
        {t({
          description:
            "Drawn as a message someone at a company sends to their own AI assistant, which then changes the company's courses.",
          message: "Add our new prices",
        })}
      </span>
      <span className={cn(PANEL_CLASS, "flex items-center gap-2 self-start rounded-es-sm py-2.5")}>
        <CheckIcon className="text-success size-4 shrink-0" />
        {t({
          description:
            "Drawn as the AI assistant's answer: the change it made waits for the person to say yes.",
          message: "Ready for you to approve",
        })}
      </span>
    </div>
  );
}

/** A lesson of theirs with the cursor in its name. */
function LessonPicture({ courses }: { courses: readonly HomePictureCourse[] }) {
  const [course] = courses;
  const name = course?.lessons[0] ?? course?.title;

  return (
    <div className={cn(PANEL_CLASS, "ring-success flex w-full items-center ring-2")}>
      <span className="line-clamp-2 min-w-0 font-medium wrap-anywhere">
        {name}
        <span className="bg-success ms-0.5 inline-block h-4 w-0.5 translate-y-0.5" />
      </span>
    </div>
  );
}

/** Them, and room for others. */
function TeamPicture() {
  const person = useDashboard()?.person;

  return (
    <div className="flex w-full items-center justify-center -space-x-2">
      <PersonAvatar
        className="ring-muted *:data-[slot=avatar-fallback]:bg-background size-14 ring-4"
        person={person}
        size="default"
      />
      {["second", "third"].map((place) => (
        <span
          className="border-muted-foreground/40 bg-muted ring-muted flex size-14 items-center justify-center rounded-full border border-dashed ring-4"
          key={place}
        >
          <PlusIcon className="text-muted-foreground size-5" />
        </span>
      ))}
    </div>
  );
}

/** One of their jobs, with a way to get ready for it. */
function JobPicture() {
  const t = useExtracted();

  return (
    <div className={cn(PANEL_CLASS, "flex w-full items-center justify-between gap-3")}>
      <span className="min-w-0 font-medium">
        {t({
          description: "An example of a job at any kind of company, drawn in a small picture.",
          message: "Customer support",
        })}
      </span>
      <span className={cn(buttonVariants({ size: "sm", variant: "outline" }), "shrink-0")}>
        {t({
          description:
            "Drawn as a button beside a job: someone who wants it learns what it asks for.",
          message: "Prepare",
        })}
      </span>
    </div>
  );
}

/** Each thing drawn as it looks in use. They're pictures: nothing in them can be pressed. */
export function HomeCardPicture({
  card,
  courses,
}: {
  card: HomeCard;
  courses: readonly HomePictureCourse[];
}) {
  const pictures: Record<HomeCard, React.ReactNode> = {
    ai: <AiPicture />,
    jobs: <JobPicture />,
    lessons: <LessonPicture courses={courses} />,
    problems: <StuckPicture courses={courses} />,
    team: <TeamPicture />,
  };

  return (
    <span
      aria-hidden="true"
      className="bg-muted flex h-48 items-center rounded-2xl px-6 select-none"
      data-slot="home-card-picture"
    >
      {pictures[card]}
    </span>
  );
}
