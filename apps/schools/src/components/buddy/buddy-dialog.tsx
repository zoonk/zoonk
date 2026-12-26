"use client";

import { changeOwnWork } from "@/lib/work/student-work-requests";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { BuddyEditor } from "@zoonk/learn/appearance/buddy-settings";
import { type BuddyChoice } from "@zoonk/learn/buddies/buddy-picker";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { safeAsync } from "@zoonk/utils/error";
import { SCHOOL_LOOK, type SchoolBuddy } from "./school-buddy";

/** The shared picker over the page, with nothing to earn in it. */
export function BuddyDialog({
  buddy,
  onClose,
  personId,
}: {
  buddy: SchoolBuddy | null;
  onClose: () => void;
  personId: string;
}) {
  const router = useRouter();
  const saveFailed = useChangeSaveFailed();

  const save = async ({ kind, name }: BuddyChoice) => {
    onClose();

    const { data: saved } = await safeAsync(() =>
      changeOwnWork("pickBuddy", { buddy: { kind, name: name.trim() || null }, personId }),
    );

    if (saved?.status === "ready") {
      router.refresh();
    } else {
      saveFailed();
    }
  };

  return (
    <BuddyEditor
      initial={{ glasses: "round", kind: buddy?.kind ?? "zu", name: buddy?.name ?? "" }}
      look={SCHOOL_LOOK}
      onClose={onClose}
      onSave={(choice) => void save(choice)}
      picked={buddy !== null}
    />
  );
}
