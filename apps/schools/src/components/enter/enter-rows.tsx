"use client";

import { LearnLink } from "@zoonk/learn/learn-link";
import { useExtracted } from "next-intl";
import { Door, Doors } from "../look/doors";

/** The other ways in, under the one this screen asks for. */
export function OtherWays({
  onAnotherClass,
  showsCamera = true,
  showsCode = false,
  showsEmail = false,
}: {
  onAnotherClass?: () => void;
  showsCamera?: boolean;
  /** Back to the class's code, from a screen that has no box for it. */
  showsCode?: boolean;
  /** First, for a student with an address of their own. Never where nobody in the class has one: it's one more thing to read. */
  showsEmail?: boolean;
}) {
  const t = useExtracted();

  return (
    <div className="mt-auto flex flex-col items-center gap-5">
      <Doors className="w-full max-w-md [--columns:var(--many)]">
        {showsEmail && (
          <Door kind="message" open={{ href: "/email" }} title={t("I use my email")} />
        )}
        {showsCamera && (
          <Door kind="loginCard" open={{ href: "/card" }} title={t("I have a card")} />
        )}
        {showsCode && (
          <Door kind="loginCode" open={{ href: "/student" }} title={t("I have a class code")} />
        )}
        {onAnotherClass && (
          <Door kind="loginCode" open={{ onClick: onAnotherClass }} title={t("Another class")} />
        )}
      </Doors>
      <LearnLink
        className="text-muted-foreground hover:text-foreground hit-area focus-visible:ring-ring/50 relative rounded-md text-sm font-medium outline-none focus-visible:ring-[3px]"
        href="/login"
      >
        {t("I’m not a student")}
      </LearnLink>
    </div>
  );
}
