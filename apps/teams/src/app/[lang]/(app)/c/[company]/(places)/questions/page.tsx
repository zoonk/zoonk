import { EmptyPlace } from "@/components/app/empty-place";
import { FreshVisit } from "@/components/app/fresh-visit";
import { AnswerQuestions } from "@/components/required/answer-questions";
import { getCompanyPath } from "@/lib/company-paths";
import { getQuestionsToMe } from "@/lib/required-reads";
import { RowsSkeleton } from "@zoonk/learn/_components/rows-skeleton";
import { PlaceChildPage, PlaceChildPageSkeleton } from "@zoonk/learn/shell/place-page";
import { MessageCircleQuestionIcon } from "lucide-react";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/questions">;

async function getTitle(): Promise<string> {
  const t = await getExtracted();

  return t({
    description: "Row that opens the questions colleagues sent to whoever is reading.",
    message: "Questions for you",
  });
}

export async function generateMetadata(): Promise<Metadata> {
  return { title: await getTitle() };
}

async function Questions({ params }: Pick<Props, "params">) {
  const [t, { company }] = await Promise.all([getExtracted(), params]);
  const { questions } = await getQuestionsToMe(company);

  return questions.length > 0 ? (
    <FreshVisit>
      <AnswerQuestions company={company} questions={questions} />
    </FreshVisit>
  ) : (
    <EmptyPlace
      icon={MessageCircleQuestionIcon}
      title={t({ description: "Nobody sent this person a question.", message: "No questions" })}
    />
  );
}

async function QuestionsFrame({ params }: Props) {
  const [t, title, { company }] = await Promise.all([getExtracted(), getTitle(), params]);

  return (
    <PlaceChildPage
      back={{ href: getCompanyPath(company), label: t("Today") }}
      className="gap-9"
      measure="column"
      title={title}
    >
      <Suspense fallback={<RowsSkeleton />}>
        <Questions params={params} />
      </Suspense>
    </PlaceChildPage>
  );
}

export default function QuestionsPage(props: Props) {
  return (
    <Suspense fallback={<PlaceChildPageSkeleton />}>
      <QuestionsFrame {...props} />
    </Suspense>
  );
}
