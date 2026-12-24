"use client";

import { ListGroup, ListRow } from "@zoonk/learn/_components/list-group";
import { GoalErrorAlert } from "@zoonk/learn/onboarding/entry/goal-error";
import { useStartAcademyCourse } from "@zoonk/learner-web/company/start-academy-course";
import { useSignUpHref } from "@zoonk/learner-web/components/learn/use-sign-up-href";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { CompanyMain } from "./company-page";
import { CoursePicture } from "./course-card";

/** A course before anyone starts it: what it solves and the lessons it promises. */
export function CourseScreen({
  color,
  companySlug,
  course: { id, imageUrl, lessons, line, title },
}: {
  color: string | null;
  companySlug: string;
  course: { id: string; imageUrl: string | null; lessons: string[]; line: string; title: string };
}) {
  const t = useExtracted();
  const signUpHref = useSignUpHref();
  const { busy, error, start } = useStartAcademyCourse({ companySlug, courseId: id });
  const words = t({ description: "Starts a course from its page.", message: "Start" });
  const problem = error && <GoalErrorAlert error={error} signUpHref={signUpHref} />;

  return (
    <CompanyMain
      bar={
        <div className="contents lg:hidden">
          <BottomBar note={problem}>
            <BottomBarActions>
              <Button busy={busy} className="w-full" onClick={start} size="lg">
                {words}
              </Button>
            </BottomBarActions>
          </BottomBar>
        </div>
      }
      className={cn(
        "grid content-start gap-8 pt-2 lg:gap-14 lg:pt-12",
        imageUrl ? "max-w-240 lg:grid-cols-2" : "max-w-2xl",
      )}
    >
      {imageUrl && (
        <CoursePicture
          className="aspect-3/2 w-full lg:aspect-square"
          color={color}
          imageUrl={imageUrl}
        />
      )}
      <div className="flex min-w-0 flex-col gap-8">
        <div className="flex flex-col gap-3">
          <h1 className="text-headline wrap-anywhere">{title}</h1>
          <p className="text-muted-foreground text-lg">{line}</p>
        </div>
        <div className="flex flex-col items-start gap-4 max-lg:hidden">
          <Button busy={busy} className="px-8" onClick={start} size="lg">
            {words}
          </Button>
          {problem}
        </div>
        <ListGroup as="ol">
          {lessons.map((lesson, index) => (
            <li key={lesson}>
              <ListRow className="items-center gap-4 py-3">
                <span className="text-muted-foreground w-4 shrink-0 text-end font-mono text-sm tabular-nums">
                  {index + 1}
                </span>
                <span className="min-w-0 text-base wrap-anywhere">{lesson}</span>
              </ListRow>
            </li>
          ))}
        </ListGroup>
      </div>
    </CompanyMain>
  );
}
