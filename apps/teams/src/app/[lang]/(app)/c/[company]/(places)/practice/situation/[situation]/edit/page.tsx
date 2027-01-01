import { PersonBar, PersonToSettle } from "@/components/practice/person-check";
import { PersonScript } from "@/components/practice/person-script";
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

/** The script of somebody people already practice with. A change has to be tested again, so its yes is here too. */
async function Script({ params }: Pick<Props, "params">) {
  const { company, situation: situationId } = await params;
  const found = await getSituationPage({ company, situationId });

  if (found.status !== "ready") {
    return missing();
  }

  const situation = found.data;

  return (
    <PlaceChildPage
      back={{
        href: getSituationPagePath({ company, situationId }),
        label: getFirstName(situation.page.person.name),
      }}
      bar={!situation.isTested && <PersonBar company={company} situation={situation} />}
      header={<PersonToSettle company={company} situation={situation} />}
    >
      <PersonScript company={company} situation={situation} />
    </PlaceChildPage>
  );
}

export default function ScriptPage({ params }: Props) {
  return (
    <Suspense fallback={<PlaceChildPageSkeleton />}>
      <Script params={params} />
    </Suspense>
  );
}
