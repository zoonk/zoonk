import { ClientMessagesProvider } from "@/i18n/client-messages-provider";

export default function DownloadLayout({ children }: LayoutProps<"/[lang]/download">) {
  return <ClientMessagesProvider scope="marketing">{children}</ClientMessagesProvider>;
}
