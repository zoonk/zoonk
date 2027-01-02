"use client";

import { useCompany } from "@/components/app/company-context";
import { getCoursePath } from "@/lib/training-paths";
import { CourseArt } from "@zoonk/learn/_components/course-cover";
import { LearnLink } from "@zoonk/learn/learn-link";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { useAskForCourse } from "./need/use-ask-for-course";
import { type Documents, type Trainings } from "./shelf/list-shelf";
import { useDocumentLine } from "./shelf/use-document-line";

/** Under a document's name: its courses, or the one press that names a course from it. */
export function DocumentUses({
  company,
  courses,
  document,
}: {
  company: string;
  courses: readonly Trainings[number][];
  document: Documents[number];
}) {
  const t = useExtracted();
  const color = useCompany()?.current.color;
  const line = useDocumentLine(document);
  const { ask, pending } = useAskForCourse(company);

  return (
    <div className="flex flex-col items-start gap-4">
      {line && <p className="text-muted-foreground text-base">{line}</p>}
      {courses.map(({ id, picture, title }) => (
        <LearnLink
          className="focus-visible:ring-ring/50 flex items-center gap-3 rounded-lg text-sm font-medium underline-offset-4 outline-none hover:underline focus-visible:ring-[3px]"
          href={getCoursePath({ company, trainingId: id })}
          key={id}
        >
          <CourseArt
            className="aspect-square w-11 shrink-0 rounded-lg"
            ground={{ company: color }}
            picture={picture}
          />
          {title}
        </LearnLink>
      ))}
      {courses.length === 0 && !document.isReading && document.problem === null && (
        // oxlint-disable-next-line zoonk/main-action-in-bar -- In the place of the courses made from it.
        <Button
          busy={pending}
          onClick={() => ask({ documentIds: [document.id], words: "" })}
          size="lg"
        >
          {t({
            description: "A button. Beside a document no course was written from yet.",
            message: "Make a course",
          })}
        </Button>
      )}
    </div>
  );
}
