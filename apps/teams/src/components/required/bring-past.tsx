"use client";

import { DropList, PasteList, PickList } from "@/components/steps/drop-list";
import { useChange } from "@/components/use-change";
import { readPastListAction } from "@/lib/actions/proof-actions";
import { getRequiredPath } from "@/lib/required-paths";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { useExtracted } from "next-intl";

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
        notOpened: t(
          "We couldn’t open that file. Save it again as an Excel file, or paste your list.",
        ),
        tooBig: t("That file is over 4 MB. Leave only the list in it."),
        tooLong: t({
          description:
            "Somebody sent a list we'd only read in part, so we read none of it. A line is a person, and columns are what stands beside each one.",
          message:
            "That’s over 6,000 lines or 400 columns. Leave only the list in it, or split it into smaller files.",
        }),
      },
    });

  return (
    <>
      <DropList onSend={send} reading={pending} />
      <PasteList
        label={t({ description: "Over a field to paste a list into.", message: "Paste your list" })}
        onSend={send}
        pending={pending}
        placeholder={t({
          description:
            "The empty field's example of a list of past training, one on each line: a name, a course and a day. Use names and a date people write in this language, and keep the two lines.",
          message: "Nina Park, First aid, 2026-03-20\nLeo Martins, Forklifts, 2025-11-04",
        })}
      />
      <PickList onSend={send} reading={pending} />
    </>
  );
}
