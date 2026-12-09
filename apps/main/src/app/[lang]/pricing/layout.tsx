import { ClientMessagesProvider } from "@/i18n/client-messages-provider";

export const ensureStatic = "navigation";

export default function PricingLayout({ children }: LayoutProps<"/[lang]/pricing">) {
  return <ClientMessagesProvider scope="pricing">{children}</ClientMessagesProvider>;
}
