import { ToHome } from "@/components/app/to-home";

export default function OldPage({ params }: PageProps<"/[lang]/c/[company]/first-month">) {
  return <ToHome params={params} />;
}
