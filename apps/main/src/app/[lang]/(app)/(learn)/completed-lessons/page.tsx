import { permanentRedirect } from "@/i18n/navigation";
import { lang } from "next/root-params";

/** The page only redirects, so it renders nothing the `instant` check could validate. */
export const instant = { unstable_disableValidation: true };

export default async function CompletedLessonsPage() {
  permanentRedirect({ href: "/lessons", locale: await lang() });
}
