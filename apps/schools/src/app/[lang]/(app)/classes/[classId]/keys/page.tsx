import { KeysPage, getKeysTitle } from "@/components/keys/keys-page";
import { type Metadata } from "next";

export async function generateMetadata(): Promise<Metadata> {
  return { title: await getKeysTitle("ways") };
}

export default function ClassKeysPage({ params }: PageProps<"/[lang]/classes/[classId]/keys">) {
  return <KeysPage params={params} shows="ways" />;
}
