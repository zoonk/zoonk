import { KeysPage } from "@/components/keys/keys-page";

export { generateKeysMetadata as generateMetadata } from "@/components/keys/keys-page";

export default function ClassKeysPage({ params }: PageProps<"/[lang]/classes/[classId]/keys">) {
  return <KeysPage params={params} shows="ways" />;
}
