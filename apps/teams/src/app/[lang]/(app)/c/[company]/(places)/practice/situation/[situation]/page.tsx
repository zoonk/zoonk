import { SituationEditor } from "@/components/practice/situation-editor";
import { getCompanyPath } from "@/lib/company-paths";
import { getSituationPage } from "@/lib/my-practice";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/practice/situation/[situation]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("The other person") };
}

async function Situation({ params }: Props) {
  const [t, { company, situation: situationId }] = await Promise.all([getExtracted(), params]);
  const found = await getSituationPage({ company, situationId });

  if (found.status !== "ready") {
    notFound();
  }

  return (
    <PlaceChildPage
      back={{ href: getCompanyPath(company, "/practice"), label: t("Practice") }}
      title={found.data.page.title}
    >
      <SituationEditor company={company} situation={found.data} />
    </PlaceChildPage>
  );
}

export default function SituationPage(props: Props) {
  return (
    <Suspense fallback={null}>
      <Situation {...props} />
    </Suspense>
  );
}
