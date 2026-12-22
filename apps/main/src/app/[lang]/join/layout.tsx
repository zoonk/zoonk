import { ClientMessagesProvider } from "@/i18n/client-messages-provider";
import "@/app/utilities.css";
import { type Metadata } from "next";

export const metadata: Metadata = { robots: { follow: false, index: false } };

export default function JoinLayout({ children }: LayoutProps<"/[lang]/join">) {
  return <ClientMessagesProvider scope="join">{children}</ClientMessagesProvider>;
}
