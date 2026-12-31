import { CompanyChildPage } from "@/components/app/company-child-page";
import { EmptyPlace } from "@/components/app/empty-place";
import { FreshVisit } from "@/components/app/fresh-visit";
import { AnswerQuestions } from "@/components/required/answer-questions";
import { getQuestionsToMe } from "@/lib/today-reads";
import { MessageCircleQuestionIcon } from "lucide-react";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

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

export default async function QuestionsPage({ params }: Props) {
  const t = await getExtracted();

  return (
    <CompanyChildPage
      back={{
        label: t({ description: "[app-home] The first page of a company's app.", message: "Home" }),
        path: "",
      }}
      measure="column"
      params={params}
      title={await getTitle()}
    >
      <Questions params={params} />
    </CompanyChildPage>
  );
}
