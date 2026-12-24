import { FreshVisit } from "@/components/app/fresh-visit";
import { PastFound } from "@/components/required/past-found";
import { getMyPlace } from "@/lib/my-company";
import { getRequiredPath } from "@/lib/required-paths";
import { getPastList } from "@/lib/required-reads";
import { getRequiredTitle } from "@/lib/required-words";
import { RowsSkeleton } from "@zoonk/learn/_components/rows-skeleton";
import { PlaceChildPage, PlaceChildPageSkeleton } from "@zoonk/learn/shell/place-page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/required/past/[list]">;

async function getTitle(): Promise<string> {
  const t = await getExtracted();
  return t("We read your list");
}

export async function generateMetadata(): Promise<Metadata> {
  return { title: await getTitle() };
}

async function Found({ params }: Pick<Props, "params">) {
  const [{ address }, { list }] = await Promise.all([
    getMyPlace({ params, place: "required" }),
    params,
  ]);

  return (
    <FreshVisit>
      <PastFound company={address} list={await getPastList(address, list)} />
    </FreshVisit>
  );
}

async function PastListFrame({ params }: Props) {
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
        <Found params={params} />
      </Suspense>
    </PlaceChildPage>
  );
}

export default function PastListPage(props: Props) {
  return (
    <Suspense fallback={<PlaceChildPageSkeleton />}>
      <PastListFrame {...props} />
    </Suspense>
  );
}
