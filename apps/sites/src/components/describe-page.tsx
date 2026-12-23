"use client";

import { describePageAction } from "@/lib/page-actions";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { ChangeSaveError } from "@zoonk/learn/_components/save-error";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { ComposerBox } from "@zoonk/learn/onboarding/entry/goal-box";
import { Paperclip } from "@zoonk/learn/onboarding/entry/paperclip";
import { ToolChips, ToolNotices } from "@zoonk/learn/tools/tool-attachments";
import { useToolBox } from "@zoonk/learn/tools/use-tool-box";
import { GUEST_ATTACH_ACTIONS } from "@zoonk/learner-web/lib/goals/guest-attach-actions";
import { useExtracted } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";

/** One sentence, another link or a file is enough to write the page from. */
export function DescribePage() {
  const t = useExtracted();
  const router = useRouter();
  const [failure, setFailure] = useState<"failed" | "limited" | null>(null);

  const box = useToolBox({
    attach: GUEST_ATTACH_ACTIONS,
    language: useAppLocale(),
    onFailed: () => setFailure("failed"),
    onSend: async (sent) => {
      setFailure(null);
      const { status } = await describePageAction(sent);

      if (status === "accepted") {
        router.refresh();
      } else {
        setFailure(status === "limited" ? "limited" : "failed");
      }
    },
  });

  return (
    <div className="flex flex-col gap-4">
      <ComposerBox
        defaultValue={box.defaultValue}
        example={t({
          description:
            "Example in the box where someone tells us in one sentence what their company does, after “We”.",
          message: "fix bikes and rent them by the day…",
        })}
        goal={box.field}
        label={t({
          description:
            "Starts the sentence someone writes about what their company does, as in “We fix bikes”.",
          message: "We",
        })}
        material={<ToolChips box={box} />}
        onDropFiles={box.material.addFiles}
        onPaste={box.pasted.paste}
        onUndo={box.pasted.undo}
        readOnly={box.sending}
      >
        {!box.capped && (
          <Paperclip
            canAttach
            full={box.material.left <= 0}
            label={t("Add a file or link")}
            onAsk={box.material.askAccount}
            onFiles={box.material.addFiles}
          />
        )}
        <EnterButton
          busy={box.sending}
          className="shrink-0 grow-0 basis-auto"
          enter="host"
          size="lg"
          type="submit"
        >
          {t("Make my page")}
        </EnterButton>
      </ComposerBox>
      <ToolNotices box={box} />
      {failure && (
        <ChangeSaveError>
          {failure === "limited"
            ? t("We’ve made all the pages we can today. Try again tomorrow.")
            : t("We couldn’t make your page. Try again.")}
        </ChangeSaveError>
      )}
    </div>
  );
}
