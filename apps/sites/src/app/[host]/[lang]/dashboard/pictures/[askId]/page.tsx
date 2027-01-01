import { AskedPictures } from "@/components/dashboard/pictures/asked-pictures";
import { readyOrMissing } from "@/lib/dashboard-answer";
import { getPictureAsk } from "@zoonk/core/brands/attachments/picture-ask";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { RowsSkeleton } from "@zoonk/learner-web/components/rows-skeleton";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[host]/[lang]/dashboard/pictures/[askId]">;

async function Ask({ params }: Props) {
  const { askId } = await params;
  const { pictures } = readyOrMissing(await getPictureAsk({ askId }));
  return <AskedPictures pictures={pictures} />;
}

export default async function PicturesPage(props: Props) {
  const t = await getExtracted();

  return (
    <PlaceChildPage
      back={{ href: "/dashboard", label: t("Home") }}
      measure="column"
      title={t({
        description: "Title of the page where someone adds pictures their AI asked them for.",
        message: "Pictures for your lesson",
      })}
    >
      <Suspense fallback={<RowsSkeleton />}>
        <Ask {...props} />
      </Suspense>
    </PlaceChildPage>
  );
}
