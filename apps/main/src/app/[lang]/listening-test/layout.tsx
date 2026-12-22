import { ClientMessagesProvider } from "@/i18n/client-messages-provider";
import { type Metadata } from "next";
import "@/app/utilities.css";

export const metadata: Metadata = {
  robots: { follow: false, index: false },
  title: "Listening test",
};

/** A temporary page to try the instrument listener on real phones. It's removed before the PR is ready. */
export default function Layout({ children }: LayoutProps<"/[lang]/listening-test">) {
  return <ClientMessagesProvider scope="learn">{children}</ClientMessagesProvider>;
}
