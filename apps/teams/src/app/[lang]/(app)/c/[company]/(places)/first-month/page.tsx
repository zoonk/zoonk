import { MyMonth } from "@/components/path/my-month";
import { getCompanyPath } from "@/lib/company-paths";
import { getMyMonth } from "@/lib/my-paths";
import { RowsSkeleton } from "@zoonk/learn/_components/rows-skeleton";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/first-month">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    title: t({
      description:
        "Row on a new person's Today page. Opens everything in their first month at a company.",
      message: "Your first month",
    }),
  };
}

async function Month({ params }: Pick<Props, "params">) {
  const { company } = await params;
  const mine = await getMyMonth(company);

  if (mine.status !== "ready" || mine.data.items.length === 0) {
    notFound();
  }

  return <MyMonth {...mine.data} />;
}

async function MonthPage({ params }: Pick<Props, "params">) {
  const [t, { company }] = await Promise.all([getExtracted(), params]);

  return (
    <PlaceChildPage
      back={{ href: getCompanyPath(company), label: t("Today") }}
      className="gap-9"
      title={t({
        description:
          "Row on a new person's Today page. Opens everything in their first month at a company.",
        message: "Your first month",
      })}
    >
      <Suspense fallback={<RowsSkeleton />}>
        <Month params={params} />
      </Suspense>
    </PlaceChildPage>
  );
}

export default function MyMonthPage({ params }: Props) {
  return (
    <Suspense fallback={null}>
      <MonthPage params={params} />
    </Suspense>
  );
}
