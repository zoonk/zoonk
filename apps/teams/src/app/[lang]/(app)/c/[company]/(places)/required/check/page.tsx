import { FreshVisit } from "@/components/app/fresh-visit";
import { LawCheck } from "@/components/required/law-check";
import { getMyPlace } from "@/lib/my-company";
import { getSettings } from "@/lib/reads";
import { getRequiredPath } from "@/lib/required-paths";
import { getLawList, getRequired } from "@/lib/required-reads";
import { getRequiredTitle } from "@/lib/required-words";
import { RowsSkeleton } from "@zoonk/learn/_components/rows-skeleton";
import { PlaceChildPage, PlaceChildPageSkeleton } from "@zoonk/learn/shell/place-page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/required/check">;

async function getTitle(): Promise<string> {
  const t = await getExtracted();

  return t({
    description: "Title over the trainings laws ask of the company whose page this is.",
    message: "What the law asks of you",
  });
}

export async function generateMetadata(): Promise<Metadata> {
  return { title: await getTitle() };
}

async function Check({ params }: Pick<Props, "params">) {
  const { address } = await getMyPlace({ params, place: "required" });

  const [list, settings, { trainings }] = await Promise.all([
    getLawList(address),
    getSettings(address),
    getRequired(address),
  ]);

  const reaching = new Set(list.laws.map(({ cardId }) => cardId));

  return (
    <FreshVisit>
      <LawCheck
        company={address}
        list={list}
        settings={settings}
        unasked={trainings.filter(({ cardId }) => cardId && !reaching.has(cardId))}
      />
    </FreshVisit>
  );
}

async function LawCheckFrame({ params }: Props) {
  const [required, title, { company }] = await Promise.all([
    getRequiredTitle(),
    getTitle(),
    params,
  ]);

  return (
    <PlaceChildPage
      back={{ href: getRequiredPath(company), label: required }}
      className="gap-9"
      title={title}
    >
      <Suspense fallback={<RowsSkeleton />}>
        <Check params={params} />
      </Suspense>
    </PlaceChildPage>
  );
}

export default function LawCheckPage(props: Props) {
  return (
    <Suspense fallback={<PlaceChildPageSkeleton />}>
      <LawCheckFrame {...props} />
    </Suspense>
  );
}
