import { ResultPage } from "@/components/tests/result-page";
import { TestQuestions } from "@/components/tests/test-questions";
import { getTestQuestionsPath } from "@/lib/check-paths";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

async function getTitle() {
  const t = await getExtracted();

  return t({
    description: "Opens how many got each question of a test.",
    message: "Each question",
  });
}

export async function generateMetadata(): Promise<Metadata> {
  return { title: await getTitle() };
}

export default async function TestQuestionsPage({
  params,
}: PageProps<"/[lang]/tests/[assignmentId]/questions">) {
  return (
    <ResultPage getPath={getTestQuestionsPath} params={params} title={await getTitle()}>
      {({ mayChange, questions, round }, assignmentId) => (
        <TestQuestions
          assignmentId={assignmentId}
          mayChange={mayChange}
          questions={questions}
          round={round}
        />
      )}
    </ResultPage>
  );
}
