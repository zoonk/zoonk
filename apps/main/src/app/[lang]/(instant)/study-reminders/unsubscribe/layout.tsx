import { ClientMessagesProvider } from "@/i18n/client-messages-provider";

export default function UnsubscribeLayout({
  children,
}: LayoutProps<"/[lang]/study-reminders/unsubscribe">) {
  return <ClientMessagesProvider scope="unsubscribe">{children}</ClientMessagesProvider>;
}
