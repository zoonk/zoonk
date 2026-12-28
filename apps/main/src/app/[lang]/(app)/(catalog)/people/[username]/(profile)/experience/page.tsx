import { PersonTabPage } from "@/components/people/person-tab-page";
import { getPersonStaticParams } from "@/data/catalog/catalog-static-params";
import { getPersonTabMetadata } from "@/lib/people/person-metadata";
import { type Metadata } from "next";

type Props = PageProps<"/[lang]/people/[username]/experience">;

// copied-on-purpose: Next.js reads a route's settings from its own file.
export const ensureStatic = "navigation";
export const instant = { unstable_disableValidation: true };

export function generateStaticParams() {
  return getPersonStaticParams();
}

export function generateMetadata({ params }: Props): Promise<Metadata> {
  return getPersonTabMetadata({ params, tab: "experience" });
}

export default function PersonExperiencePage({ params }: Props) {
  return <PersonTabPage params={params} tab="experience" />;
}
