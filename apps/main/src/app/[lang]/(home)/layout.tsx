import { ClientMessagesProvider } from "@/i18n/client-messages-provider";

export default function HomeLayout({ children }: LayoutProps<"/[lang]">) {
  return <ClientMessagesProvider scope="goal">{children}</ClientMessagesProvider>;
}
