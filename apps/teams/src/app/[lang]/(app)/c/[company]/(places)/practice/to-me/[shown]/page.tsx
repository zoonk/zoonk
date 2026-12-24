import { FreshVisit } from "@/components/app/fresh-visit";
import { AnswerShown } from "@/components/practice/answer-shown";
import { getCompanyPath } from "@/lib/company-paths";
import { getShownPractice } from "@/lib/my-practice";
import { PendingTitle, PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/practice/to-me/[shown]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Shown to you") };
}

async function findShown({ params }: Pick<Props, "params">) {
  const { company, shown: shownId } = await params;
  const found = await getShownPractice({ company, shownId });
  return found.status === "ready" ? { company, shown: found.data } : notFound();
}

async function Title({ params }: Pick<Props, "params">) {
  const { shown } = await findShown({ params });
  return `${shown.by}: ${shown.words.title}`;
}

async function Shown({ params }: Pick<Props, "params">) {
  const { company, shown } = await findShown({ params });

  return (
    <FreshVisit>
      <AnswerShown company={company} key={shown.id} shown={shown} />
    </FreshVisit>
  );
}

async function Opened({ params }: Props) {
  const [t, { company }] = await Promise.all([getExtracted(), params]);

  return (
    <PlaceChildPage
      back={{ href: getCompanyPath(company, "/practice"), label: t("Practice") }}
      title={
        <Suspense fallback={<PendingTitle />}>
          <Title params={params} />
        </Suspense>
      }
    >
      <Suspense fallback={null}>
        <Shown params={params} />
      </Suspense>
    </PlaceChildPage>
  );
}

export default function ShownToMePage(props: Props) {
  return (
    <Suspense fallback={null}>
      <Opened {...props} />
    </Suspense>
  );
}
