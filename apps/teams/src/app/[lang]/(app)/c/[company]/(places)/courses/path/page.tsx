import { Paths } from "@/components/path/paths";
import { getCompanyPath } from "@/lib/company-paths";
import { getPaths } from "@/lib/my-paths";
import { RowsSkeleton } from "@zoonk/learn/_components/rows-skeleton";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/courses/path">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    title: t({
      description: "The page of what each new person at a company gets in their first month.",
      message: "First months",
    }),
  };
}

async function MyPaths({ params }: Pick<Props, "params">) {
  const { company } = await params;
  const found = await getPaths(company);

  if (found.status !== "ready") {
    notFound();
  }

  return <Paths company={company} paths={found.data} />;
}

async function PathsPage({ params }: Pick<Props, "params">) {
  const [t, { company }] = await Promise.all([getExtracted(), params]);

  return (
    <PlaceChildPage
      back={{ href: getCompanyPath(company, "/courses"), label: t("Courses") }}
      className="gap-10"
      title={t({
        description: "The page of what each new person at a company gets in their first month.",
        message: "First months",
      })}
    >
      <Suspense fallback={<RowsSkeleton />}>
        <MyPaths params={params} />
      </Suspense>
    </PlaceChildPage>
  );
}

export default function FirstMonthsPage({ params }: Props) {
  return (
    <Suspense fallback={null}>
      <PathsPage params={params} />
    </Suspense>
  );
}
