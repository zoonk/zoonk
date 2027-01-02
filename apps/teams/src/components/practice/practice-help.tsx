"use client";

import { type SeenPractice } from "@zoonk/core/practice/see-practice";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { TaskFrame, TaskMainLink } from "@zoonk/learn/shell/task-frame";
import { buttonVariants } from "@zoonk/ui/components/button";
import { getCountryName } from "@zoonk/utils/countries";
import { ExternalLinkIcon, EyeOffIcon, PhoneIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { QuietLine } from "./practice-parts";

function toDial(call: string): string {
  return `tel:${call.replaceAll(/[^\d*#+]/gu, "")}`;
}

/** The scene stopped because of something they said about themselves. Nobody is told it did. */
export function PracticeHelp({
  exitHref,
  help: { country, emergency, isListed, lines },
}: {
  exitHref: string;
  help: NonNullable<SeenPractice["help"]>;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const place = country && getCountryName({ country, userLanguage: locale });

  return (
    <TaskFrame
      exitHref={exitHref}
      footer={
        <TaskMainLink href={exitHref}>
          {t({ description: "[button] Leaves a finished screen.", message: "Done" })}
        </TaskMainLink>
      }
    >
      <header className="flex flex-col gap-3">
        <h1 className="text-title text-balance">{t("Are you safe right now?")}</h1>
        <p className="text-reading leading-relaxed">
          {emergency
            ? t("If you’re in danger, call {number} now.", { number: emergency })
            : t("If you’re in danger, call your emergency number now.")}
        </p>
      </header>

      {emergency && (
        // oxlint-disable-next-line zoonk/main-action-in-bar -- Nothing on the page matters more, so it comes first.
        <a className={buttonVariants({ className: "w-full", size: "xl" })} href={toDial(emergency)}>
          <PhoneIcon aria-hidden="true" />
          {t({
            description:
              "[phone] A button. Dials an emergency number, such as 911: a real phone call, not a practice.",
            message: "Call {number}",
            values: { number: emergency },
          })}
        </a>
      )}

      <section className="flex flex-col gap-1">
        <h2 className="font-semibold">{t("Somebody to talk to")}</h2>
        {!isListed && (
          <p className="text-sm">
            {place
              ? t(
                  "We don’t have a number for this in {country}. This page lists people you can talk to:",
                  { country: place },
                )
              : t(
                  "We don’t have a number for where you are. This page lists people you can talk to:",
                )}
          </p>
        )}
        <ListGroup as="ul">
          {lines.map(({ call, name, url }) => (
            <li className="flex min-h-14 items-center gap-3 py-2" key={url + name}>
              <a
                className="min-w-0 flex-1 text-sm font-medium wrap-break-word underline-offset-4 hover:underline"
                href={url}
                rel="noreferrer"
                target="_blank"
              >
                {name}
              </a>
              {call ? (
                <a
                  className={buttonVariants({ size: "sm", variant: "outline" })}
                  href={toDial(call)}
                >
                  <PhoneIcon aria-hidden="true" />
                  {call}
                </a>
              ) : (
                <ExternalLinkIcon aria-hidden="true" className="text-muted-foreground size-4" />
              )}
            </li>
          ))}
        </ListGroup>
      </section>

      <QuietLine icon={<EyeOffIcon aria-hidden="true" />}>
        {t("We didn’t keep what you said, and nobody is told")}
      </QuietLine>
    </TaskFrame>
  );
}
