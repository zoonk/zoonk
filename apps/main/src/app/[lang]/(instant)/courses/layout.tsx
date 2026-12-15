import { ClientMessagesProvider } from "@/i18n/client-messages-provider";

/** Explore courses and each subject's page are written whole before they're served. */
export const ensureStatic = "navigation";

/** Their client parts share the app's catalogs, as the library's pages do. */
export default function CoursesLayout({ children }: LayoutProps<"/[lang]/courses">) {
  return <ClientMessagesProvider scope="learn">{children}</ClientMessagesProvider>;
}
