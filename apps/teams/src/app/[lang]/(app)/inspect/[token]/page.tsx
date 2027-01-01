import { Inspection } from "@/components/required/inspection";

export default function InspectionPage({ params }: PageProps<"/[lang]/inspect/[token]">) {
  return <Inspection isWhole={false} params={params} />;
}
