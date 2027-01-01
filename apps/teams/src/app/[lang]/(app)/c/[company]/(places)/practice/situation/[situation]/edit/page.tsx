import { SituationEditor } from "@/components/practice/situation-editor";
import { getSituationPage } from "@/lib/my-practice";
import { getSituationPagePath } from "@/lib/practice-paths";
import { missing } from "@/lib/ready-or-missing";
import { PlaceChildPage, PlaceChildPageSkeleton } from "@zoonk/learn/shell/place-page";
import { getFirstName } from "@zoonk/utils/first-name";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/practice/situation/[situation]/edit">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("The other person") };
}

async function Edit({ params }: Pick<Props, "params">) {
  const { company, situation: situationId } = await params;
  const found = await getSituationPage({ company, situationId });

  return found.status === "ready" ? (
    <PlaceChildPage
      back={{
        href: getSituationPagePath({ company, situationId }),
        label: getFirstName(found.data.page.person.name),
      }}
      measure="column"
      title={found.data.page.title}
    >
      <SituationEditor company={company} situation={found.data} />
    </PlaceChildPage>
  ) : (
    missing()
  );
}

export default function EditPage({ params }: Props) {
  return (
    <Suspense fallback={<PlaceChildPageSkeleton />}>
      <Edit params={params} />
    </Suspense>
  );
}
