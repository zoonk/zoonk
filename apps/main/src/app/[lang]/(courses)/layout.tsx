import { ClientMessagesProvider } from "@/i18n/client-messages-provider";

/**
 * The library's public course, chapter and lesson pages: the same for everyone and for search, in
 * the public site's frame. What a learner sees differently is read in the browser. Their client
 * parts share the app's catalogs. They sit outside `(instant)` because chapter and lesson pages
 * answer whole on each request, which Next allows only when no layout above them sets `instant`.
 */
export default function LibraryLayout({ children }: LayoutProps<"/[lang]">) {
  return <ClientMessagesProvider scope="learn">{children}</ClientMessagesProvider>;
}
