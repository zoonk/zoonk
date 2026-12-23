import { SolutionPage, getSolutionMetadata } from "@/components/marketing/solution-page";
import { SOLUTION_CONTENT } from "@/components/marketing/solutions/solution-content";
import { PublicNotFound } from "@/components/public/public-not-found";
import { SOLUTION_SLUGS, isSolutionSlug } from "@/lib/public/marketing-pages";
import {
  NotFoundPage,
  getNotFoundMetadata,
} from "@zoonk/learner-web/components/errors/not-found-page";
import { type Metadata } from "next";

type Props = PageProps<"/[lang]/solutions/[slug]">;

/** Written whole before it's served, one page per slug, so an unknown one answers a real 404. */
export const ensureStatic = "navigation";

/**
 * The page is all one static answer, so it reads its address outside any boundary: inside one, its
 * skeleton would ship in the HTML, and a slow first visit would show it. Links prefetch it in full,
 * so a tap is still instant without the check.
 */
export const instant = { unstable_disableValidation: true };

export function generateStaticParams() {
  return SOLUTION_SLUGS.map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;

  if (!isSolutionSlug(slug)) {
    return getNotFoundMetadata();
  }

  return getSolutionMetadata({ content: await SOLUTION_CONTENT[slug](), slug });
}

export default async function Solution({ params }: Props) {
  const { slug } = await params;

  if (!isSolutionSlug(slug)) {
    return (
      <NotFoundPage>
        <PublicNotFound />
      </NotFoundPage>
    );
  }

  return <SolutionPage content={await SOLUTION_CONTENT[slug]()} slug={slug} />;
}
