import { permanentRedirect } from "@/i18n/navigation";
import { lang } from "next/root-params";

export default async function CompletedLessonsPage() {
  permanentRedirect({ href: "/lessons", locale: await lang() });
}
