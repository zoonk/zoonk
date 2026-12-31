"use client";

import { getTrainingLessonPath } from "@/lib/school-paths";
import { type CourseToTake, type Training } from "@zoonk/core/schools/training/get-training";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import {
  ListGroup,
  ListRowBody,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useFormatDuration } from "@zoonk/learn/_utils/time-format";
import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { cn } from "@zoonk/ui/lib/utils";
import { GraduationCapIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { CardFrame } from "../today/card-frame";
import { CertificateRow } from "./certificate-row";

function toNext({ id, nextLessonId }: CourseToTake) {
  return getTrainingLessonPath({ courseId: id, lessonId: nextLessonId });
}

/** A course they began: how far it is, and the time it took so far. */
function BegunCourse({ course, isFirst }: { course: CourseToTake; isFirst: boolean }) {
  const t = useExtracted();
  const formatDuration = useFormatDuration();
  const { done, lessons, minutes, title } = course;

  const label = t({ description: "Goes on with work already begun.", message: "Continue" });

  return (
    <CardFrame>
      <div className="flex min-w-0 flex-1 flex-col gap-4">
        <h2 className="text-2xl font-semibold tracking-tight text-balance wrap-anywhere">
          {title}
        </h2>
        <div className="flex max-w-md flex-col gap-2">
          <Meter>
            <MeterFill className="bg-success" share={done / lessons} />
          </Meter>
          <span className="text-muted-foreground flex justify-between gap-4 font-mono text-xs tabular-nums">
            <span>{t("{done, number} of {lessons, number} lessons", { done, lessons })}</span>
            {minutes > 0 && <span>{formatDuration(minutes)}</span>}
          </span>
        </div>
      </div>
      {isFirst ? (
        // oxlint-disable-next-line zoonk/main-action-in-bar -- One card of the page.
        <EnterLink className="shrink-0" href={toNext(course)} size="lg">
          {label}
        </EnterLink>
      ) : (
        <LearnLink
          className={cn(buttonVariants({ size: "lg", variant: "outline" }), "shrink-0")}
          href={toNext(course)}
        >
          {label}
        </LearnLink>
      )}
    </CardFrame>
  );
}

function CourseRow({ course }: { course: CourseToTake }) {
  const t = useExtracted();
  const count = course.lessons;

  return (
    <ListRowLink href={toNext(course)}>
      <ListRowIcon>
        <GraduationCapIcon />
      </ListRowIcon>
      <ListRowBody>
        <ListRowContent>
          <ListRowTitle className="line-clamp-2">{course.title}</ListRowTitle>
        </ListRowContent>
        <ListRowTrailing>
          {t("{count, plural, one {# lesson} other {# lessons}}", { count })}
        </ListRowTrailing>
      </ListRowBody>
    </ListRowLink>
  );
}

/** What a teacher takes for themselves: what they began, what else there is, and what they finished. */
export function TrainingView({
  certificates,
  courses,
}: Pick<Training, "courses"> & {
  certificates: readonly (Training["certificates"][number] & { href: string })[];
}) {
  const t = useExtracted();
  const begun = courses.filter(({ isBegun }) => isBegun);
  const others = courses.filter(({ isBegun }) => !isBegun);

  return (
    <div className="flex flex-col gap-10">
      {begun.length > 0 && (
        <div className="flex flex-col gap-3">
          {begun.map((course, index) => (
            <BegunCourse course={course} isFirst={index === 0} key={course.id} />
          ))}
          <p className="text-muted-foreground text-sm">
            {t("Time counts while you’re in a lesson. A page left open counts nothing.")}
          </p>
        </div>
      )}
      {others.length > 0 && (
        <PageSection>
          {begun.length > 0 && <PageSectionTitle>{t("More courses")}</PageSectionTitle>}
          <ListGroup as="ul">
            {others.map((course) => (
              <li key={course.id}>
                <CourseRow course={course} />
              </li>
            ))}
          </ListGroup>
        </PageSection>
      )}
      {certificates.length > 0 && (
        <PageSection>
          <PageSectionTitle>{t("Certificates")}</PageSectionTitle>
          <ListGroup as="ul">
            {certificates.map(({ code, href, minutes, title }) => (
              <li key={code}>
                <CertificateRow href={href} minutes={minutes} title={title} />
              </li>
            ))}
          </ListGroup>
        </PageSection>
      )}
      {courses.length + certificates.length === 0 && (
        <p className="text-muted-foreground text-sm">{t("Nothing here yet")}</p>
      )}
    </div>
  );
}
