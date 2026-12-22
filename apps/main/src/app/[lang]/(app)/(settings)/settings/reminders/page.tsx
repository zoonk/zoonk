import { setNewsletterAction } from "@/lib/newsletter-actions";
import { RemindersPage } from "@zoonk/learner-web/settings/reminders-page";

export { getRemindersMetadata as generateMetadata } from "@zoonk/learner-web/settings/reminders-page";

export default function Page() {
  return <RemindersPage setNewsletter={setNewsletterAction} />;
}
