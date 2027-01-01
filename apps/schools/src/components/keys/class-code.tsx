"use client";

import { openClassCodeAction } from "@/lib/keys-actions";
import { useChange } from "@/lib/use-change";
import { showCode } from "@zoonk/core/schools/keys/key-code";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { getKindPicture } from "../look/kind-stickers";
import { ON_COVER_CLASS, SchoolCover } from "../look/school-cover";

/** What every student of a class types first, large enough to copy from here onto a board. */
export function ClassCode({
  classId,
  code,
  letsBackIn,
}: {
  classId: string;
  /** Null until somebody makes it. */
  code: string | null;
  /** Several can't get in, which is what somebody guessing does, and a new code ends it for all of them. */
  letsBackIn: boolean;
}) {
  const t = useExtracted();
  const router = useRouter();
  const { change, pending } = useChange();

  const openCode = (isNew: boolean) =>
    change(() => openClassCodeAction({ classId, isNew }), { onDone: () => router.refresh() });

  return (
    <CoverShelf>
      {code ? (
        <SchoolCover
          actions={
            letsBackIn && (
              <Button
                busy={pending}
                className={ON_COVER_CLASS}
                onClick={() => openCode(true)}
                size="lg"
                variant="outline"
              >
                {t("New code, and let everyone in")}
              </Button>
            )
          }
          line={t("Write this on the board")}
          picture={getKindPicture("loginCode")}
          title={
            <span className="@container flex flex-wrap items-center justify-between gap-x-3 gap-y-1 @min-[32rem]/cover:justify-start @min-[32rem]/cover:gap-x-6">
              <span className="font-mono text-[clamp(2rem,13cqw,3.75rem)] leading-none tracking-wide whitespace-nowrap">
                {showCode(code)}
              </span>
              {!letsBackIn && (
                <Button busy={pending} onClick={() => openCode(true)} size="sm" variant="ghost">
                  {t("New code")}
                </Button>
              )}
            </span>
          }
        />
      ) : (
        <SchoolCover
          actions={
            <EnterButton busy={pending} onClick={() => openCode(false)} size="lg">
              {t({
                description: "[button] Makes the code a class logs in with.",
                message: "Make the code",
              })}
            </EnterButton>
          }
          picture={getKindPicture("loginCode")}
          title={t({
            description: "Over the button that makes the code a class logs in with.",
            message: "A code for the board",
          })}
        />
      )}
    </CoverShelf>
  );
}
