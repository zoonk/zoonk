import { AddLanguage } from "@/components/language/add-language";
import { languageOptions } from "@/components/language/language-options";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { isUuid } from "@zoonk/utils/uuid";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/classes/[classId]/language">;
export async function generateMetadata() {
  const t = await getExtracted();
  return { title: t("Add a language") };
}
async function PickLanguage({ params, searchParams }: Props) {
  const [{ classId }, { language }] = await Promise.all([params, searchParams]);

  if (!isUuid(classId)) {
    notFound();
  }

  return (
    <AddLanguage
      classId={classId}
      languages={await languageOptions()}
      language={typeof language === "string" ? language : undefined}
    />
  );
}
export default function LanguagePage(props: Props) {
  return (
    <Suspense fallback={<Skeleton className="h-36 rounded-xl" />}>
      <PickLanguage {...props} />
    </Suspense>
  );
}
