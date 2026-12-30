import { ClientMessagesProvider } from "@/i18n/client-messages-provider";

export default function ContinueLayout({ children }: LayoutProps<"/[lang]/continue">) {
  return <ClientMessagesProvider scope="continue">{children}</ClientMessagesProvider>;
}
