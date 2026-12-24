"use client";

import { CompanyMark } from "@zoonk/ui/components/company-mark";
import {
  CompanyPageInProgress,
  CompanyPageStep,
} from "@zoonk/ui/patterns/company-page/company-page";
import { useExtracted } from "next-intl";
import { type RefObject, useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";

/**
 * The page a company just asked for, over this one from the press until its own address answers. Its
 * site draws the same wait, so the browser goes from one to the other with nothing moving.
 */
export function MakingPage({
  returnFocus,
  website,
}: {
  /** What takes the focus again when the page couldn't be made. */
  returnFocus: RefObject<HTMLElement | null>;
  website: string;
}) {
  const t = useExtracted("websiteBox");
  const dialog = useRef<HTMLDialogElement>(null);

  // A layout effect, so it's closed while still in the page: until then nothing under it takes focus.
  useLayoutEffect(() => {
    const opened = dialog.current;
    const field = returnFocus.current;
    opened?.showModal();

    return () => {
      opened?.close();
      field?.focus();
    };
  }, [returnFocus]);

  return createPortal(
    <dialog
      aria-label={t("Making your page")}
      className="duration-base m-0 h-dvh max-h-none w-full max-w-none overflow-y-auto overscroll-contain transition-opacity starting:opacity-0"
      // Esc would leave the page being made with nothing on screen saying so.
      onCancel={(event) => event.preventDefault()}
      ref={dialog}
    >
      <CompanyPageInProgress
        bar={
          <span className="text-balance">
            {t({
              description:
                "On a page we made for a company from its website, which opens only from its private link.",
              message: "Only people with this link can see this page",
            })}
          </span>
        }
        company={
          <span className="flex min-w-0 items-center gap-2.5 text-base font-semibold">
            <CompanyMark className="size-7" name={website} />
            <span className="truncate">{website}</span>
          </span>
        }
        title={t("Making your page")}
      >
        <CompanyPageStep current>{website}</CompanyPageStep>
        <CompanyPageStep>
          {t({
            description:
              "The question a company's page asks its visitors, such as “What do you want to do with Marlowick?”.",
            message: "Your page’s question",
          })}
        </CompanyPageStep>
        <CompanyPageStep>{t("Your first course")}</CompanyPageStep>
      </CompanyPageInProgress>
    </dialog>,
    document.body,
  );
}
