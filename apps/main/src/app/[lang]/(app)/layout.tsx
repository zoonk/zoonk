import { LinkIntentPreloads } from "@/components/learn/link-intent-preloads";
import { AppBanner } from "@/components/marketing/app-download/app-banner";
import { VisitorBarLinks } from "@/components/public/visitor-bar-links";
import { VisitorStartButton } from "@/components/public/visitor-start";
import { ClientMessagesProvider } from "@/i18n/client-messages-provider";
import { FRAME_COLUMN_CLASS } from "@zoonk/learn/shell/learn-shell";
import { LearnFrame } from "@zoonk/learner-web/frame/learn-frame";
import { CommandPaletteScope } from "../app-command-palette";
import "@/app/utilities.css";

/** One frame, so the sidebar and bars stay mounted and each page's prefetch carries just its own content. */
export default function AppLayout({ children }: LayoutProps<"/[lang]">) {
  return (
    <ClientMessagesProvider scope="learn">
      <LinkIntentPreloads />
      <LearnFrame
        bar={<AppBanner className={FRAME_COLUMN_CLASS} />}
        visitor={{ bar: <VisitorBarLinks />, start: <VisitorStartButton /> }}
      >
        {children}
      </LearnFrame>
      <CommandPaletteScope />
    </ClientMessagesProvider>
  );
}
