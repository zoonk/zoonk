import { ClientMessagesProvider } from "@/i18n/client-messages-provider";

export default function FeaturesLayout({ children }: LayoutProps<"/[lang]/features">) {
  return <ClientMessagesProvider scope="marketing">{children}</ClientMessagesProvider>;
}
