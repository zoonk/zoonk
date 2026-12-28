"use client";

import { type BrandCourse } from "@zoonk/core/brands/directory/contract";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowLeading,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageTitle } from "@zoonk/learn/_components/page";
import { LogInLink, SignUpLinks, SignUpMainLink } from "@zoonk/learn/_components/subscribe-gate";
import {
  OnDemandGoalErrorMessage,
  loadGoalError,
} from "@zoonk/learn/onboarding/entry/on-demand-goal-error";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button, buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useSignUpHref } from "../components/learn/use-sign-up-href";
import { Link } from "../i18n/navigation";
import { CompanyMain } from "./company-main";
import { CoursePicture } from "./course-card";
import { useStartAcademyCourse } from "./start-academy-course";

function Lessons({ lessons }: { lessons: string[] }) {
  return (
    <ListGroup as="ol">
      {lessons.map((lesson, index) => (
        <li key={lesson}>
          <ListRow className="gap-4">
            <ListRowLeading className="text-muted-foreground w-4 justify-end font-mono text-sm tabular-nums">
              {index + 1}
            </ListRowLeading>
            <ListRowContent className="py-3">
              <ListRowTitle className="text-base font-normal">{lesson}</ListRowTitle>
            </ListRowContent>
          </ListRow>
        </li>
      ))}
    </ListGroup>
  );
}

/** A course before anyone starts it: what it solves and the lessons it promises. */
export function CourseScreen({
  color,
  companySlug,
  course: { id, imageUrl, lessons, line, title },
  isInApp = false,
  tryHref,
}: {
  color: string | null;
  companySlug: string;
  course: Pick<BrandCourse, "id" | "imageUrl" | "lessons" | "line" | "title">;
  /** In the app's frame, whose bar over it already leads back. */
  isInApp?: boolean;
  /**
   * For the company's own team before anyone else can start it: where its first lesson plays without
   * a plan, or null while it has none.
   */
  tryHref?: string | null;
}) {
  const t = useExtracted();
  const signUpHref = useSignUpHref();
  const { busy, error, start } = useStartAcademyCourse({ companySlug, courseId: id });

  const words = t({
    description: "[start-button] Starts a course from its page.",
    message: "Start",
  });

  const problem = error && <OnDemandGoalErrorMessage error={error} />;

  const drawAction = (className: string, inBar: boolean) => {
    if (tryHref) {
      return (
        <Link className={cn(buttonVariants({ size: "lg" }), className)} href={tryHref}>
          {words}
        </Link>
      );
    }

    if (error?.needsAccount) {
      return inBar ? (
        <SignUpLinks href={signUpHref} />
      ) : (
        <div className="flex flex-wrap gap-2">
          <SignUpMainLink href={signUpHref} />
          <LogInLink href={signUpHref} />
        </div>
      );
    }

    return (
      <Button
        busy={busy}
        className={className}
        onClick={() => {
          loadGoalError();
          start();
        }}
        size="lg"
      >
        {words}
      </Button>
    );
  };

  const bar = (
    <BottomBar note={problem}>
      <BottomBarActions>{drawAction("w-full lg:w-auto lg:px-8", true)}</BottomBarActions>
    </BottomBar>
  );

  return (
    <CompanyMain
      bar={tryHref !== null && (isInApp ? bar : <div className="contents lg:hidden">{bar}</div>)}
      className={cn(
        "grid content-start gap-8 pt-2 lg:gap-14",
        !isInApp && "lg:pt-12",
        imageUrl ? "max-w-240 lg:grid-cols-2" : "max-w-2xl",
      )}
      isInApp={isInApp}
    >
      {imageUrl && (
        <CoursePicture className="aspect-3/2 w-full" color={color} imageUrl={imageUrl} isMain />
      )}
      <div className="flex min-w-0 flex-col gap-8">
        <div className="flex flex-col gap-3">
          <PageTitle>{title}</PageTitle>
          <p className="text-muted-foreground text-base">{line}</p>
        </div>
        {!isInApp && tryHref !== null && (
          <div className="flex flex-col items-start gap-4 max-lg:hidden">
            {drawAction("px-8", false)}
            {problem}
          </div>
        )}
        <Lessons lessons={lessons} />
      </div>
    </CompanyMain>
  );
}
