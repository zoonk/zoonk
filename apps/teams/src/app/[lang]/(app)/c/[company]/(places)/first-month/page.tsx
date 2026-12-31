import { goHome } from "@/lib/go-home";

export default function OldPage({ params }: PageProps<"/[lang]/c/[company]/first-month">) {
  return goHome(params);
}
