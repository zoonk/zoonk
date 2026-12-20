import { ClientMessagesProvider } from "@/i18n/client-messages-provider";
import "@/app/utilities.css";

/** The product's own screens, so they read the learn catalog as the app does. */
export default function DemoLayout({ children }: LayoutProps<"/[lang]/demo/[screen]">) {
  return <ClientMessagesProvider scope="learn">{children}</ClientMessagesProvider>;
}
