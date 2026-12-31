import { AddLanguage } from "@/components/language/add-language";
import { languageOptions } from "@/components/language/language-options";
import { getClassPath } from "@/lib/school-paths";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { isUuid } from "@zoonk/utils/uuid";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = { params: Promise<{ classId: string }> };
export async function generateMetadata() {
  const t = await getExtracted();
  return { title: t("Add a language") };
}
async function PickLanguage({ params }: Props) {
  const [{ classId }, t] = await Promise.all([params, getExtracted()]);

  if (!isUuid(classId)) {
    notFound();
  }

  return (
    <PlaceChildPage
      measure="column"
      back={{ href: getClassPath(classId), label: t("Class") }}
      title={t("What are they learning?")}
    >
      <AddLanguage languages={await languageOptions()} classId={classId} />
    </PlaceChildPage>
  );
}
export default function LanguagePage({ params }: Props) {
  return (
    <Suspense fallback={<Skeleton className="h-36 rounded-xl" />}>
      <PickLanguage params={params} />
    </Suspense>
  );
}
