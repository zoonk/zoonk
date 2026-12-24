"use client";

import { useAppLocale } from "@/i18n/use-app-locale";
import { makePageAction } from "@/lib/make-page-action";
import { parseWebsiteAddress } from "@/lib/website-address";
import { SiteBar, SiteBarField, SiteBarSubmit } from "@zoonk/ui/components/site-bar";
import { useLeavePage } from "@zoonk/ui/hooks/use-leave-page";
import { safeAsync } from "@zoonk/utils/error";
import { parseFormField } from "@zoonk/utils/form";
import { useExtracted } from "next-intl";
import { useActionState, useRef, useState } from "react";
import { ReadingWebsite } from "./reading-website";

type Answer = "failed" | "invalid" | null;

/** The page's one action: a company's website, sent to be read, which its own setup then opens. */
export function WebsiteBox({ id }: { id: string }) {
  const t = useExtracted("websiteBox");
  const locale = useAppLocale();
  const field = useRef<HTMLInputElement>(null);
  const noteId = `${id}-note`;
  const [website, setWebsite] = useState("");
  // Read from the field, since what the action sets shows only once it ends.
  const address = parseWebsiteAddress(website);
  const { leave, leaving } = useLeavePage();

  const [problem, send, sending] = useActionState(
    async (_previous: Answer, form: FormData): Promise<Answer> => {
      const sent = parseWebsiteAddress(parseFormField(form, "website") ?? "");

      if (!sent) {
        field.current?.focus();
        return "invalid";
      }

      const { data } = await safeAsync(() => makePageAction({ locale, website: sent }));

      if (data?.status === "ready") {
        leave(data.url);
        return null;
      }

      return data?.status ?? "failed";
    },
    null,
  );

  return (
    <div className="st-start">
      <SiteBar action={send} noValidate>
        <SiteBarField
          aria-describedby={noteId}
          aria-invalid={problem === "invalid" || undefined}
          autoCapitalize="none"
          autoComplete="url"
          autoCorrect="off"
          enterKeyHint="go"
          id={id}
          inputMode="url"
          label={t({
            description:
              "Starts the sentence a visitor finishes in the box with their company's website: “Our website is yourcompany.com”.",
            message: "Our website is",
          })}
          name="website"
          onChange={(event) => setWebsite(event.target.value)}
          placeholder={t({
            description: "An example website in an empty box. Keep it a made-up address.",
            message: "yourcompany.com",
          })}
          readOnly={sending}
          ref={field}
          spellCheck={false}
          value={website}
        />
        <SiteBarSubmit busy={sending || leaving}>
          {t({
            description:
              "[begin] The button that reads the website a company typed, the first step to its academy.",
            id: "startAcademy",
            message: "Start",
          })}
        </SiteBarSubmit>
      </SiteBar>
      <p className="st-note" id={noteId} role="status">
        {problem ? (
          <span className="brands-problem">
            {problem === "invalid"
              ? t({
                  description:
                    "Under the box when what was typed isn't a website's address. One short line.",
                  message: "Type a website, such as yourcompany.com.",
                })
              : t({
                  description: "Under the box when the website couldn't be read. One short line.",
                  message: "We couldn’t read your website. Try again.",
                })}
          </span>
        ) : (
          t({
            description:
              "Under the box where a visitor types their company's website: a company's academy opens to everyone without paying.",
            message: "Going live is free.",
          })
        )}
      </p>
      {address && (sending || leaving) && (
        <ReadingWebsite
          returnFocus={field}
          website={new URL(address).hostname.replace(/^www\./u, "")}
        />
      )}
    </div>
  );
}
