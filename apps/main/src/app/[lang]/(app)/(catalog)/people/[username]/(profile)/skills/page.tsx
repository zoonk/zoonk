import { getPersonStaticParams } from "@/data/catalog/catalog-static-params";
import { getPersonTabMetadata } from "@/lib/people/person-metadata";
import { openPersonTab, readPerson } from "@/lib/people/read-person";
import { type Metadata } from "next";

type Props = PageProps<"/[lang]/people/[username]/skills">;

// copied-on-purpose: Next.js reads a route's settings from its own file.
export const ensureStatic = "navigation";
export const instant = { unstable_disableValidation: true };

export function generateStaticParams() {
  return getPersonStaticParams();
}

export function generateMetadata({ params }: Props): Promise<Metadata> {
  return getPersonTabMetadata({ params, tab: "skills" });
}

export default async function PersonSkillsPage({ params }: Props) {
  const { language, person } = await readPerson(params);

  if (person) {
    openPersonTab({ asked: "skills", language, person });
  }

  return null;
}
