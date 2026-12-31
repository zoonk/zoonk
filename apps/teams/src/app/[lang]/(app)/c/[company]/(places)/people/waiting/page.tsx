import { goHome } from "@/lib/go-home";

export default function OldPage({ params }: PageProps<"/[lang]/c/[company]/people/waiting">) {
  return goHome(params);
}
