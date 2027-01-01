import { IdeaSection } from "@/components/marketing/idea-section";
import { getFeatureNames } from "@/components/marketing/marketing-names";
import { type WeighedExam, getExamOrderIdea } from "@/components/marketing/pages/exam-order-idea";
import { type ExamPage } from "@zoonk/core/exams/page/exam-page-contract";
import { type CourseTone } from "./course-tone";

/** The exam, or the first of its jobs, phases or papers whose notice says what every subject counts. */
function findWeighed(exam: ExamPage): WeighedExam | null {
  const weighed = [exam, ...exam.jobs].find(({ worth }) => worth.length > 0);

  const names = weighed?.parts.flatMap(({ choices, subjects }) =>
    [...subjects, ...choices].map(({ name }) => name),
  );

  return weighed ? { subjects: [...new Set(names)], worth: weighed.worth } : null;
}

/** Where a plan for this exam starts, drawn from its own notice. */
export async function ExamOrder({ exam, tone }: { exam: ExamPage; tone: CourseTone }) {
  const [idea, names] = await Promise.all([
    getExamOrderIdea({ weighed: findWeighed(exam) }),
    getFeatureNames(),
  ]);

  return (
    <IdeaSection
      flip
      idea={{
        ...idea,
        id: "order",
        link: { name: names["study-plan"].name, slug: "study-plan" },
        // The first screen's own color would run into it.
        tone: tone === "mint" ? "sky" : "mint",
      }}
    />
  );
}
