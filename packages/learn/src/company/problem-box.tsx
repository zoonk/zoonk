"use client";

import { EnterButton } from "../_components/enter-button";

/** Its controls keep a line of their own under the words, since the box is the page's one question. */
export const COMPANY_BOX_CLASSES = {
  controls:
    "@xl:col-span-2 @xl:col-start-1 @xl:row-start-3 justify-between pt-3 [&>:first-child]:-ms-3",
  form: "rounded-2xl p-4 shadow-[0_1px_2px_rgb(0_0_0/0.04),0_12px_32px_-16px_rgb(0_0_0/0.18)] sm:p-5",
  label: "sm:text-xl",
  say: "@xl:col-span-2 min-h-16 content-start sm:[&_:is(textarea,[data-slot=goal-example])]:text-xl",
};

export function CompanyBoxButton({ busy, children }: { busy: boolean; children: React.ReactNode }) {
  return (
    <EnterButton
      busy={busy}
      className="shrink-0 grow-0 basis-auto"
      enter="host"
      size="lg"
      type="submit"
    >
      {children}
    </EnterButton>
  );
}
