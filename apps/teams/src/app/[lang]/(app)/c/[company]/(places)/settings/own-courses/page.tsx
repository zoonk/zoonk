import { FreshVisit } from "@/components/app/fresh-visit";
import { WhoForm } from "@/components/library/who-form";
import { getCompanyPath } from "@/lib/company-paths";
import { getMyPlace } from "@/lib/my-company";
import { getWhoLearnsAlone } from "@/lib/my-library";
import { getWritingCost } from "@/lib/my-trainings";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { RowsSkeleton } from "@zoonk/learn/_components/rows-skeleton";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { formatPrice } from "@zoonk/utils/currency";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { lang } from "next/root-params";
import { Suspense } from "react";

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
      <FreshVisit>
        <WhoForm company={address} groups={groups} who={who} />
      </FreshVisit>
      <p className="text-muted-foreground max-w-prose text-sm">
        {t({
          description:
            "On the setting of who may learn any subject at a company. {price} is a price, such as $0.60.",
          message:
            "It’s in your price. A lesson nobody has asked for yet costs about {price} of AI, once. You never see what anyone picks.",
          values: { price: formatPrice(lessonCents, currency, locale) },
        })}
      </p>
    </>
  );
}

async function WhoFrame({ params }: Pick<Props, "params">) {
  const [t, title, { company }] = await Promise.all([getExtracted(), getTitle(), params]);

  return (
    <PlaceChildPage
      back={{ href: getCompanyPath(company, "/settings"), label: t("Settings") }}
      className="gap-10"
      title={title}
    >
      <Suspense fallback={<RowsSkeleton />}>
        <WhoLearns params={params} />
      </Suspense>
    </PlaceChildPage>
  );
}

export default function OwnCoursesPage({ params }: Props) {
  return (
    <Suspense fallback={null}>
      <WhoFrame params={params} />
    </Suspense>
  );
}
