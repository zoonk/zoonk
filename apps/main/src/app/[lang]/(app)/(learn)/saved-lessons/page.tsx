import { permanentRedirect } from "@/i18n/navigation";
import { lang } from "next/root-params";

export default async function SavedLessonsPage() {
  permanentRedirect({ href: "/lessons?tab=saved", locale: await lang() });
}
