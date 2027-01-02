import { KeysPage } from "@/components/keys/keys-page";

export { generateKeysMetadata as generateMetadata } from "@/components/keys/keys-page";

export default function StudentKeysPage({
  params,
}: PageProps<"/[lang]/classes/[classId]/keys/students">) {
  return <KeysPage params={params} shows="students" />;
}
