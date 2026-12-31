import { InlineScript } from "@zoonk/ui/components/inline-script";
import { SidebarStateScript } from "@zoonk/ui/components/sidebar";
import { Toaster } from "@zoonk/ui/components/toast";
import { FONT_VARIABLES } from "@zoonk/ui/fonts";
import { timeZoneCookieScript } from "@zoonk/utils/time-zone-cookie-script";
import { type Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Zoonk Admin", template: "%s | Zoonk Admin" },
};

export const instant = {
  unstable_samples: [
    {
      cookies: [
        { name: "__Secure-better-auth.session_token", value: null },
        { name: "better-auth.session_token", value: null },
        { name: "tz", value: null },
      ],
      headers: [
        ["accept-language", null],
        ["authorization", null],
        ["host", "admin.zoonk.com"],
        ["next-action", null],
        ["rsc", null],
        ["x-vercel-ip-timezone", null],
        // Every session read looks for it, and Admin never has it.
        ["x-zoonk-site", null],
      ],
      params: {
        all: ["sample"],
        batchId: "sample",
        fixId: "sample",
        id: "sample",
        missing: ["sample"],
      },
      searchParams: {
        end: null,
        error: null,
        excluded: null,
        format: null,
        from: null,
        give: null,
        kind: null,
        language: null,
        limit: null,
        merged: null,
        model: null,
        offset: null,
        outcome: null,
        page: null,
        period: null,
        promptVersion: null,
        search: null,
        sort: null,
        source: null,
        start: null,
        status: null,
        tab: null,
        threshold: null,
        view: null,
        visibility: null,
      },
    },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // The sidebar script marks `<html>` before React hydrates it.
    <html className={FONT_VARIABLES} lang="en" suppressHydrationWarning>
      <head>
        <SidebarStateScript />
        <InlineScript script={timeZoneCookieScript()} />
      </head>
      <body className="font-sans antialiased">
        <Toaster closeLabel="Close" label="Notifications" />
        {children}
      </body>
    </html>
  );
}
