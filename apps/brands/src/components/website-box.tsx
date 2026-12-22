"use client";

import { useAppLocale } from "@/i18n/use-app-locale";
import { makePageAction } from "@/lib/make-page-action";
import { parseWebsiteAddress } from "@/lib/website-address";
import { SiteBar, SiteBarField, SiteBarSubmit } from "@zoonk/ui/components/site-bar";
import { safeAsync } from "@zoonk/utils/error";
import { parseFormField } from "@zoonk/utils/form";
import { useExtracted } from "next-intl";
import { useActionState, useEffect, useRef, useState } from "react";

type Answer = "failed" | "invalid" | "opening" | null;

/** The page's one action: a company's website, sent to be made into its page, which then opens. */
export function WebsiteBox({ id }: { id: string }) {
  const t = useExtracted("websiteBox");
  const locale = useAppLocale();
  const field = useRef<HTMLInputElement>(null);
  const noteId = `${id}-note`;
  const [website, setWebsite] = useState("");
  const [visit, setVisit] = useState(0);

  const [answer, send, sending] = useActionState(
    async (_previous: Answer, form: FormData): Promise<Answer> => {
      const address = parseWebsiteAddress(parseFormField(form, "website") ?? "");

      if (!address) {
        field.current?.focus();
        return "invalid";
      }

      const { data } = await safeAsync(() => makePageAction({ locale, website: address }));

      if (data?.status === "ready") {
        globalThis.location.assign(data.url);
        return "opening";
      }

      field.current?.focus();
      return data?.status ?? "failed";
    },
    null,
  );

  // Back from the made page restores this one as it was left, its button still busy.
  useEffect(() => {
    const startOver = (event: PageTransitionEvent) => {
      if (event.persisted) {
        setVisit((current) => current + 1);
      }
    };

    globalThis.addEventListener("pageshow", startOver);
    return () => globalThis.removeEventListener("pageshow", startOver);
  }, []);

  const problem = answer === "failed" || answer === "invalid" ? answer : null;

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
        <SiteBarSubmit busy={sending || answer === "opening"} key={visit}>
          {t({
            description:
              "The button that makes a company's learning page from its website. The page can be seen before paying.",
            message: "Make my page",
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
                  description: "Under the box when the page couldn't be made. One short line.",
                  message: "We couldn’t make your page. Try again.",
                })}
          </span>
        ) : (
          t({
            description: "Under the box where a visitor types their company's website.",
            message: "See your page before you pay.",
          })
        )}
      </p>
    </div>
  );
}
