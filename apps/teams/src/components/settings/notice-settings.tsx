"use client";

import { useTellSent } from "@/components/hears/use-tell-sent";
import { useChange } from "@/components/use-change";
import { changeNoticeLineAction, sendNoticeAction } from "@/lib/actions/company-actions";
import { EditTextDialog } from "@zoonk/learn/_components/edit-text-dialog";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { useExtracted, useFormatter } from "next-intl";
import { useState } from "react";

const MAX_LINE = 280;

export function NoticeSettings({
  children,
  company,
  line,
  people,
  read,
  unread,
}: {
  children: React.ReactNode;
  company: string;
  line: string | null;
  people: number;
  read: number;
  unread: number;
}) {
  const t = useExtracted();
  const format = useFormatter();
  const { change, pending, save } = useChange();
  const tellSent = useTellSent(company);
  const [writing, setWriting] = useState(false);

  return (
    <>
      {people > 1 && (
        <div className="flex flex-col gap-3">
          <p className="flex flex-wrap items-baseline gap-x-2">
            <BigQuantity>{format.number(read)}</BigQuantity>
            <span className="text-muted-foreground">
              {t({
                description:
                  "Right after a large number: how many people at a company read the page that says who sees what. With 3 before it, it reads “3 of 12 have read it”.",
                message: "of {people, number} have read it",
                values: { people },
              })}
            </span>
          </p>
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
          onSave={(text) => save(() => changeNoticeLineAction(company, text))}
          placeholder={t("Such as who to ask, or what you agreed with your union.")}
          title={t("Add a line of your own")}
          value={line ?? ""}
        />
      )}
      <BottomBar>
        <BottomBarActions
          secondary={
            <Button onClick={() => setWriting(true)} variant="outline">
              {line
                ? t("Change your line")
                : t({
                    description: "[notice-line] Adds a company's own words to a notice.",
                    id: "addNoticeLine",
                    message: "Add a line",
                  })}
            </Button>
          }
        >
          {unread > 0 && (
            <EnterButton
              busy={pending}
              onClick={() =>
                change(() => sendNoticeAction(company), {
                  onReady: (sent) =>
                    tellSent(
                      t(
                        "{count, plural, one {# person gets an email} other {# people get an email}}",
                        { count: sent.people },
                      ),
                      sent,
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
