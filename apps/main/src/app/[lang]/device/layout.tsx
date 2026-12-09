import { ClientMessagesProvider } from "@/i18n/client-messages-provider";

export default function DeviceLayout({ children }: LayoutProps<"/[lang]/device">) {
  return <ClientMessagesProvider scope="device">{children}</ClientMessagesProvider>;
}
