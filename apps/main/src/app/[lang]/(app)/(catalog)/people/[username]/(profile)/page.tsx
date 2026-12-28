import { PersonTabPage } from "@/components/people/person-tab-page";
import { getPersonStaticParams } from "@/data/catalog/catalog-static-params";
import { getPersonMetadata } from "@/lib/people/person-metadata";
import { readPerson } from "@/lib/people/read-person";
import { type Metadata } from "next";

type Props = PageProps<"/[lang]/people/[username]">;

export const ensureStatic = "navigation";
export const instant = { unstable_disableValidation: true };

export function generateStaticParams() {
  return getPersonStaticParams();
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { person } = await readPerson(params);
  return getPersonMetadata({ path: "", person });
}

export default function PersonPage({ params }: Props) {
  return <PersonTabPage params={params} tab={null} />;
}
