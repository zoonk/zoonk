"use client";

import { useChange } from "@/components/use-change";
import { changeNoticeLineAction, sendNoticeAction } from "@/lib/actions/company-actions";
import { EditTextDialog } from "@zoonk/learn/_components/edit-text-dialog";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { useExtracted } from "next-intl";
import { useState } from "react";

const MAX_LINE = 280;

/** The page everybody reads once, how many did, and the one line the company may add to it. */
export function NoticeSettings({
  children,
  company,
  line,
  people,
  read,
  unread,
}: {
  /** The page itself, as people see it. */
  children: React.ReactNode;
  company: string;
  line: string | null;
  people: number;
  read: number;
  /** How many get an email when it's sent. */
  unread: number;
}) {
  const t = useExtracted();
  const { change, pending } = useChange();
  const [writing, setWriting] = useState(false);

  return (
    <>
      {people > 1 && (
        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium">
            {t("{read} of {people} have read it", { people: String(people), read: String(read) })}
          </span>
          <Meter className="max-w-sm">
            <MeterFill className="bg-success" share={read / people} />
          </Meter>
        </div>
      )}
      {children}
      {writing && (
        <EditTextDialog
          description={t("Everybody reads the page again when you change it.")}
          label={t("Your line")}
          maxLength={MAX_LINE}
          multiline
          onClose={() => setWriting(false)}
          onSave={async (text) => {
            const saved = await changeNoticeLineAction(company, text);
            return saved.status === "ready";
          }}
          placeholder={t("Such as who to ask, or what you agreed with your union.")}
          title={t("Add a line of your own")}
          value={line ?? ""}
        />
      )}
      <BottomBar>
        <BottomBarActions
          secondary={
            <Button onClick={() => setWriting(true)} size="xl" variant="outline">
              {line ? t("Change your line") : t("Add a line")}
            </Button>
          }
        >
          {unread > 0 && (
            <EnterButton
              busy={pending}
              onClick={() =>
                change(() => sendNoticeAction(company), {
                  onReady: (sent) =>
                    showSuccessToast(
                      t(
                        "{count, plural, one {# person gets an email} other {# people get an email}}",
                        { count: sent.people },
                      ),
                    ),
                  refusals: { everybodyRead: t("Everybody who came in has read it.") },
                })
              }
            >
              {t("{count, plural, one {Send it to # person} other {Send it to # people}}", {
                count: unread,
              })}
            </EnterButton>
          )}
        </BottomBarActions>
      </BottomBar>
    </>
  );
}
