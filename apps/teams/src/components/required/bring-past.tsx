"use client";

import { ListSheet } from "@/components/people/list-sheet";
import { useSendFile } from "@/components/steps/list-files";
import { useChange } from "@/components/use-change";
import { readPastListAction } from "@/lib/actions/proof-actions";
import { getRequiredPath } from "@/lib/required-paths";
import { PictureCard, PictureCards } from "@zoonk/learn/_components/picture-card";
import { getSticker } from "@zoonk/learn/stickers/stickers";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { useFileDrop } from "@zoonk/ui/hooks/use-file-drop";
import { useExtracted } from "next-intl";
import { useState } from "react";

/** One card for a list however it comes: dropped on it, picked or pasted. */
export function BringPast({ company }: { company: string }) {
  const t = useExtracted();
  const router = useRouter();
  const { change, pending } = useChange();
  const [isOpen, setIsOpen] = useState(false);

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

  const sendFile = useSendFile(send);
  const drop = useFileDrop(([file]) => !pending && sendFile(file));

  const sendText = (text: string) => {
    const form = new FormData();
    form.set("text", text);
    send(form);
  };

  return (
    <div className="data-dragging:bg-muted -m-3 rounded-2xl p-3" {...drop}>
      <PictureCards fill>
        <PictureCard
          open={{ onClick: () => setIsOpen(true) }}
          picture={getSticker("contract")}
          state={pending ? "making" : "ready"}
          title={t({
            description:
              "Opens where somebody pastes a list, or picks its file. A file can be dropped on it too.",
            message: "Paste a list, or drop a file",
          })}
        />
      </PictureCards>
      {isOpen && (
        <ListSheet
          isReading={pending}
          onClose={() => setIsOpen(false)}
          placeholder={t({
            description:
              "The empty field's example of a list of past training, one on each line: a name, a course and a day. Use names and a date people write in this language, and keep the two lines.",
            message: "Nina Park, First aid, 2026-03-20\nLeo Martins, Forklifts, 2025-11-04",
          })}
          sendFile={sendFile}
          sendText={sendText}
        />
      )}
    </div>
  );
}
