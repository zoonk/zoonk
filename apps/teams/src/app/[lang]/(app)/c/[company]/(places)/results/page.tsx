import { ToHome } from "@/components/app/to-home";

export default function OldPage({ params }: PageProps<"/[lang]/c/[company]/results">) {
  return <ToHome params={params} />;
}
