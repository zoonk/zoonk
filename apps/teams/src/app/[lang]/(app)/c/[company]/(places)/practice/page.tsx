import { CompanyRootPage } from "@/components/app/company-page";
import { EmptyPlace } from "@/components/app/empty-place";
import { getMyPlace } from "@/lib/my-company";
import { MessagesSquareIcon } from "lucide-react";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/practice">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    title: t({
      description: "The page of calls and chats somebody practices before the real ones.",
      message: "Practice",
    }),
  };
}

async function Practice({ params }: Pick<Props, "params">) {
  const [t] = await Promise.all([getExtracted(), getMyPlace({ params, place: "practice" })]);
  return <EmptyPlace icon={MessagesSquareIcon} title={t("Nothing to practice yet")} />;
}

export default async function PracticePage({ params }: Props) {
  const t = await getExtracted();

  return (
    <CompanyRootPage
      title={t({
        description: "The page of calls and chats somebody practices before the real ones.",
        message: "Practice",
      })}
    >
      <Suspense fallback={null}>
        <Practice params={params} />
      </Suspense>
    </CompanyRootPage>
  );
}
