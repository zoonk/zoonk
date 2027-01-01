import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { safeAsync } from "@zoonk/utils/error";
import { useTransition } from "react";

/** One student with nothing in yet, whose work their teacher answers for. */
export type ForStudent = {
  assignmentId: string;
  enrollmentId: string;
  name: string;
  onClose: () => void;
};

/** Saves what a teacher says for a student, then closes the sheet and shows them as done. */
export function useSaveForStudent({ onClose }: Pick<ForStudent, "onClose">) {
  const router = useRouter();
  const failed = useChangeSaveFailed();
  const [isSaving, startSaving] = useTransition();

  const finish = () => {
    onClose();
    router.refresh();
  };

  const save = (send: () => Promise<boolean>, onSaved: () => void = finish) =>
    startSaving(async () => {
      const { data: isSaved, error } = await safeAsync(send);

      if (error || !isSaved) {
        failed();
      } else {
        onSaved();
      }
    });

  return { finish, isSaving, save };
}
