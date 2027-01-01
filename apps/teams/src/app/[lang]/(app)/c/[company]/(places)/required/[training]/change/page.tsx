import { LawChanged } from "@/components/required/law-changed";
import { getMyPlace } from "@/lib/my-company";
import { missing } from "@/lib/ready-or-missing";
import { getRequirementPath } from "@/lib/required-paths";
import { getLawChange } from "@/lib/required-reads";
import { findLawCard } from "@zoonk/core/requirements/requirements";
import { PlaceChildPage, PlaceChildPageSkeleton } from "@zoonk/learn/shell/place-page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/required/[training]/change">;

async function getTitle(): Promise<string> {
  const t = await getExtracted();
  return t({ description: "Title of a page about a change in a law.", message: "What changes" });
}

export async function generateMetadata(): Promise<Metadata> {
  return { title: await getTitle() };
}

async function Change({ params }: Pick<Props, "params">) {
  const [title, { address }, { training }] = await Promise.all([
    getTitle(),
    getMyPlace({ params, place: "required" }),
    params,
  ]);

  const change = await getLawChange(address, training);
  const card = findLawCard(change.cardId) ?? (await missing());

  return (
    <PlaceChildPage
      back={{ href: getRequirementPath(address, training), label: change.title }}
      // The cover says it, larger.
      header={<h1 className="sr-only">{title}</h1>}
    >
      <LawChanged card={card} company={address} seen={change} trainingId={training} />
    </PlaceChildPage>
  );
}

export default function LawChangePage({ params }: Props) {
  return (
    <Suspense fallback={<PlaceChildPageSkeleton />}>
      <Change params={params} />
    </Suspense>
  );
}
