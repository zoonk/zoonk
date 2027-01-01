import { KeysPage, getKeysTitle } from "@/components/keys/keys-page";
import { type Metadata } from "next";

export async function generateMetadata(): Promise<Metadata> {
  return { title: await getKeysTitle("students") };
}

export default function StudentKeysPage({
  params,
}: PageProps<"/[lang]/classes/[classId]/keys/students">) {
  return <KeysPage params={params} shows="students" />;
}
