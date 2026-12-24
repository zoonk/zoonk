import { CompanyChildPage } from "@/components/app/company-child-page";
import { FreshVisit } from "@/components/app/fresh-visit";
import { WhoForm } from "@/components/library/who-form";
import { getMyPlace } from "@/lib/my-company";
import { getWhoLearnsAlone } from "@/lib/my-library";
import { getWritingCost } from "@/lib/my-trainings";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { formatPrice } from "@zoonk/utils/currency";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { lang } from "next/root-params";

type Props = PageProps<"/[lang]/c/[company]/settings/own-courses">;

async function getTitle(): Promise<string> {
  const t = await getExtracted();

  return t({
    description:
      "Setting: who at a company may learn any subject they pick, on the company's plan.",
    message: "Who can learn anything they want",
  });
}

export async function generateMetadata(): Promise<Metadata> {
  return { title: await getTitle() };
}

async function WhoLearns({ params }: Pick<Props, "params">) {
  const { address } = await getMyPlace({ params, place: "settings" });

  const [t, locale, { groups, who }, { currency, lessonCents }] = await Promise.all([
    getExtracted(),
    lang(),
    getWhoLearnsAlone(address).then(readyOrMissing),
    getWritingCost(address).then(readyOrMissing),
  ]);

  return (
    <>
      <p className="text-muted-foreground max-w-prose text-sm">
        {t({
          description:
            "On the setting of who may learn any subject at a company. {price} is a price, such as $0.60.",
          message: "A new lesson costs about {price}, once.",
          values: { price: formatPrice(lessonCents, currency, locale) },
        })}
      </p>
      <FreshVisit>
        <WhoForm company={address} groups={groups} who={who} />
      </FreshVisit>
    </>
  );
}

export default async function OwnCoursesPage({ params }: Props) {
  const t = await getExtracted();

  return (
    <CompanyChildPage
      back={{ label: t("Settings"), path: "/settings" }}
      measure="column"
      params={params}
      title={await getTitle()}
    >
      <WhoLearns params={params} />
    </CompanyChildPage>
  );
}
