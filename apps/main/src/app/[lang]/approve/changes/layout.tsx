import { ClientMessagesProvider } from "@/i18n/client-messages-provider";

/** It draws lessons as people see them, whose words come from the player's catalogs. */
export default function ApproveChangesLayout({ children }: LayoutProps<"/[lang]/approve/changes">) {
  return <ClientMessagesProvider scope="learn">{children}</ClientMessagesProvider>;
}
