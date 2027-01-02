import { NotFoundScreen } from "@/components/not-found-screen";
import { GuidePage, getGuideMetadata } from "@/docs/guide-page";
import { DOC_SLUGS } from "@/docs/slugs";
import {
  NotFoundPage,
  getNotFoundMetadata,
} from "@zoonk/learner-web/components/errors/not-found-page";
import { FIRST_DOC, findDocSlug } from "@zoonk/ui/lib/site-docs";
import { type Metadata } from "next";

type Props = PageProps<"/[lang]/docs/[page]">;

export const ensureStatic = "navigation";

export const instant = { unstable_disableValidation: true };

export function generateStaticParams() {
  return DOC_SLUGS.filter((slug) => slug !== FIRST_DOC).map((page) => ({ page }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { page } = await params;
  const slug = findDocSlug(DOC_SLUGS, [page]);
  return slug ? getGuideMetadata(slug) : getNotFoundMetadata();
}

export default async function Page({ params }: Props) {
  const { page } = await params;
  const slug = findDocSlug(DOC_SLUGS, [page]);

  return slug ? (
    <GuidePage slug={slug} />
  ) : (
    <NotFoundPage>
      <NotFoundScreen />
    </NotFoundPage>
  );
}
