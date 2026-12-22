import { ClientMessagesProvider } from "@/i18n/client-messages-provider";
import "@/app/utilities.css";

export default function Layout({ children }: LayoutProps<"/[lang]/b/[brandSlug]/jobs">) {
  return <ClientMessagesProvider scope="learn">{children}</ClientMessagesProvider>;
}
