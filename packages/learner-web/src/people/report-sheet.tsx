"use client";

import { type ReportReason } from "@zoonk/db/enums";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { useSave } from "@zoonk/learn/_components/use-save";
import { Button } from "@zoonk/ui/components/button";
import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { RadioGroup, RadioGroupItem, RadioGroupOption } from "@zoonk/ui/components/radio-group";
import { Textarea } from "@zoonk/ui/components/textarea";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { sendReport } from "./report-request";

const WORDS_LIMIT = 1000;

const REASONS = ["impersonation", "offensive", "spam", "other"] as const satisfies ReportReason[];

export type ReportTarget =
  | { id: string; kind: "project"; name: string; username: string }
  | { kind: "person"; name: string; username: string };

function useReasonNames(): Record<ReportReason, string> {
  const t = useExtracted();

  return {
    impersonation: t({
      description: "A reason to report somebody's page: it says it's another person's.",
      message: "Pretending to be someone",
    }),
    offensive: t({ description: "A reason to report somebody's page.", message: "Offensive" }),
    other: t({ description: "A reason to report somebody's page.", message: "Something else" }),
    spam: t({ description: "A reason to report somebody's page.", message: "Spam" }),
  };
}

export function ReportSheet({ onClose, target }: { onClose: () => void; target: ReportTarget }) {
  const t = useExtracted();
  const names = useReasonNames();
  const saveFailed = useChangeSaveFailed();
  const { isPending, save } = useSave();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [words, setWords] = useState("");

  const send = (picked: ReportReason) =>
    save(
      async () => {
        const isSent = await sendReport({
          projectId: target.kind === "project" ? target.id : undefined,
          reason: picked,
          username: target.username,
          words: picked === "other" ? words.trim() : "",
        });

        if (!isSent) {
          saveFailed();
        }

        return isSent;
      },
      () => {
        onClose();

        showSuccessToast(
          t({
            description: "After somebody reports a page.",
            message: "Thanks. We’ll take a look.",
          }),
        );
      },
    );

  return (
    <Drawer onOpenChange={(open) => !open && !isPending && onClose()} open>
      <DrawerPopup opensOnField={false}>
        <SheetHeader>
          <DrawerTitle>
            {t({
              description:
                "The title over the reasons to report a page. {name} is the person or their work.",
              message: "Report {name}",
              values: { name: target.name },
            })}
          </DrawerTitle>
        </SheetHeader>
        <DrawerContent className="flex flex-col gap-4 pt-1">
          <RadioGroup
            aria-label={t({
              description: "Read by screen readers over the reasons to report a page.",
              message: "Reason",
            })}
            className="divided-rows flex flex-col gap-0"
            onValueChange={(value) => {
              const picked = REASONS.find((name) => name === value);

              if (picked) {
                setReason(picked);
              }
            }}
            value={reason}
          >
            {REASONS.map((name) => (
              <RadioGroupOption
                className="flex min-h-13 cursor-pointer items-center justify-between gap-4 leading-normal"
                key={name}
              >
                <span className="text-base font-medium">{names[name]}</span>
                <RadioGroupItem value={name} />
              </RadioGroupOption>
            ))}
          </RadioGroup>
          {reason === "other" && (
            <Textarea
              aria-label={t({
                description: "The field where somebody says what's wrong with a page.",
                message: "What’s wrong",
              })}
              className="min-h-24"
              maxLength={WORDS_LIMIT}
              onChange={(event) => setWords(event.target.value)}
              placeholder={t({
                description: "The field where somebody says what's wrong with a page.",
                message: "What’s wrong",
              })}
              value={words}
            />
          )}
        </DrawerContent>
        <DrawerFooter>
          <Button
            busy={isPending}
            disabled={!reason || (reason === "other" && !words.trim())}
            onClick={() => reason && send(reason)}
            size="lg"
          >
            {t({
              description:
                "A button, as on a social network: denounces somebody's page for breaking the rules.",
              message: "Report",
            })}
          </Button>
        </DrawerFooter>
      </DrawerPopup>
    </Drawer>
  );
}
