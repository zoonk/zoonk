import { Inspection } from "@/components/required/inspection";

export default function WholeInspectionPage({
  params,
}: PageProps<"/[lang]/inspect/[token]/everything">) {
  return <Inspection isWhole params={params} />;
}
