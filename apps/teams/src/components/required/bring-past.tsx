"use client";

import { DropList, PasteList, PickList } from "@/components/steps/drop-list";
import { useChange } from "@/components/use-change";
import { readPastListAction } from "@/lib/actions/proof-actions";
import { getRequiredPath } from "@/lib/required-paths";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { useExtracted } from "next-intl";

/** Any list of who was taught what and when: a spreadsheet, or another platform's own export. */
export function BringPast({ company }: { company: string }) {
  const t = useExtracted();
  const router = useRouter();
  const { change, pending } = useChange();

  const send = (form: FormData) =>
    change(() => readPastListAction(company, form), {
      onReady: ({ id }) => router.push(getRequiredPath(company, `/past/${id}`)),
      refusals: {
        noDays: t({
          description: "Somebody sent a list of past training where we found no dates.",
          message: "We couldn’t find the day of any training there. Add a column with the dates.",
        }),
        nobodyFound: t("We couldn’t find any names there. Try a list with a name on each line."),
        tooBig: t("That file is over 4 MB. Leave only the list in it."),
      },
    });

  return (
    <>
      <p className="text-muted-foreground max-w-prose text-sm">
        {t({
          description: "Over a place to drop a list of trainings people took before.",
          message:
            "Send any list with names, courses and dates. What’s still good counts, and the next time falls on the right day.",
        })}
      </p>
      <DropList onSend={send} reading={pending} />
      <PasteList
        label={t({ description: "Over a field to paste a list into.", message: "Or paste it" })}
        onSend={send}
        pending={pending}
        placeholder={"Nina Park, First aid, 2026-03-20\nLeo Martins, Forklifts, 2025-11-04"}
      />
      <PickList onSend={send} reading={pending} />
    </>
  );
}
