"use client";

import { StepPage } from "@/components/steps/step-page";
import { getCertificatePath } from "@/lib/required-paths";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Input } from "@zoonk/ui/components/input";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";

/** For a code we don't know: the code as they typed it, to put right against the paper and look again. */
export function FindCertificate({ typed }: { typed: string }) {
  const t = useExtracted();
  const router = useRouter();
  const [code, setCode] = useState(typed);
  const [pending, startTransition] = useTransition();
  const asked = code.trim();

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        startTransition(() => router.push(getCertificatePath(encodeURIComponent(asked))));
      }}
    >
      <StepPage
        bar={
          <BottomBar>
            <BottomBarActions>
              <EnterButton busy={pending} disabled={!asked || asked === typed} type="submit">
                {t({
                  description: "A button. Looks for a certificate again, by its corrected code.",
                  message: "Check again",
                })}
              </EnterButton>
            </BottomBarActions>
          </BottomBar>
        }
        title={t({
          description: "Somebody typed the code of a certificate that doesn't exist.",
          message: "We don’t have a certificate with this code",
        })}
      >
        <Input
          aria-label={t({
            description: "Names a field, for screen readers: the code printed on a certificate.",
            message: "The code on the paper",
          })}
          autoCapitalize="characters"
          autoComplete="off"
          className="font-mono"
          onChange={(event) => setCode(event.target.value)}
          spellCheck={false}
          value={code}
        />
      </StepPage>
    </form>
  );
}
