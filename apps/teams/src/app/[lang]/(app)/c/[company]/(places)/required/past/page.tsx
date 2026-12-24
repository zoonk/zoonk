import { BringPast } from "@/components/required/bring-past";
import { getMyPlace } from "@/lib/my-company";
import { getRequiredPath } from "@/lib/required-paths";
import { getRequiredTitle } from "@/lib/required-words";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/required/past">;

async function getTitle(): Promise<string> {
  const t = await getExtracted();

  return t({
    description: "Row that brings in what people were taught before the company used Zoonk.",
    message: "Training from before Zoonk",
  });
}

export async function generateMetadata(): Promise<Metadata> {
  return { title: await getTitle() };
}

async function Past({ params }: Pick<Props, "params">) {
  const { address } = await getMyPlace({ params, place: "required" });
  return <BringPast company={address} />;
}

export default async function PastPage({ params }: Props) {
  const [required, title, { company }] = await Promise.all([
    getRequiredTitle(),
    getTitle(),
    params,
  ]);

  return (
    <PlaceChildPage
      back={{ href: getRequiredPath(company), label: required }}
      className="gap-9"
      measure="column"
      title={title}
    >
      <Suspense fallback={null}>
        <Past params={params} />
      </Suspense>
    </PlaceChildPage>
  );
}
