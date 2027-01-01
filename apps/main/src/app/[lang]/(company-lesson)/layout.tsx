import { ClientMessagesProvider } from "@/i18n/client-messages-provider";
import "@/app/utilities.css";

/** A company's lesson fills the screen, and is the same page for everyone. */
export default function CompanyLessonLayout({ children }: LayoutProps<"/[lang]">) {
  return <ClientMessagesProvider scope="learn">{children}</ClientMessagesProvider>;
}
