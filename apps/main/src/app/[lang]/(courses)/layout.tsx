import { ClientMessagesProvider } from "@/i18n/client-messages-provider";
import { AppPageHistory } from "@zoonk/learner-web/frame/app-page-history";

/**
 * Explore courses and the public course, chapter and lesson pages: marketing pages in the public
 * site's frame, the same for everyone and for search. What a learner sees differently is read in the
 * browser. Their client parts share the app's catalogs, as they did inside the app's frame.
 */
export default function CoursesLayout({ children }: LayoutProps<"/[lang]">) {
  return (
    <ClientMessagesProvider scope="learn">
      <AppPageHistory />
      {children}
    </ClientMessagesProvider>
  );
}
