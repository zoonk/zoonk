import { ClientMessagesProvider } from "@/i18n/client-messages-provider";

export default function SolutionsLayout({ children }: LayoutProps<"/[lang]/solutions">) {
  return <ClientMessagesProvider scope="marketing">{children}</ClientMessagesProvider>;
}
