import { IdeaSection } from "@/components/marketing/idea-section";
import { getFeatureNames } from "@/components/marketing/marketing-names";
import { type WeighedExam, getExamOrderIdea } from "@/components/marketing/pages/exam-order-idea";
import { type ExamPage } from "@zoonk/core/exams/page/exam-page-contract";
import { type CourseTone } from "./course-tone";

/** What every subject of the exam counts, or of the first of its jobs, phases or papers that says it. */
function readWeighed(exam: ExamPage): WeighedExam {
  const job = exam.worth.length > 0 ? undefined : exam.jobs.find(({ worth }) => worth.length > 0);
  const { parts, worth } = job ?? exam;

  const names = parts.flatMap(({ choices, subjects }) =>
    [...subjects, ...choices].map(({ name }) => name),
  );

  return { job: job?.name ?? null, subjects: [...new Set(names)], worth };
}

export async function ExamOrder({ exam, tone }: { exam: ExamPage; tone: CourseTone }) {
  const [idea, names] = await Promise.all([
    getExamOrderIdea({ exam: readWeighed(exam) }),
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
