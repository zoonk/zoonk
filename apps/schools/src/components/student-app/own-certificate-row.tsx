"use client";

import { getStudentCertificatePath } from "@/lib/school-paths";
import { changeOwnWork } from "@/lib/work/student-work-requests";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { safeAsync } from "@zoonk/utils/error";
import { AwardIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useTransition } from "react";

/** On a finished course. It opens the one they have, and gives it when the course's end was missed. */
export function OwnCertificateRow({
  classSubjectId,
  courseId,
}: {
  classSubjectId: string;
  courseId: string;
}) {
  const t = useExtracted();
  const router = useRouter();
  const saveFailed = useChangeSaveFailed();
  const [isOpening, startOpening] = useTransition();

  const open = () =>
    startOpening(async () => {
      const { data: taken } = await safeAsync(() =>
        changeOwnWork("takeCertificate", { classSubjectId, courseId }),
      );

      if (taken?.status === "ready") {
        router.push(getStudentCertificatePath(taken.data));
      } else {
        saveFailed();
      }
    });

  return (
    <ListGroup>
      <ListRowButton aria-busy={isOpening} disabled={isOpening} onClick={open}>
        <ListRowIcon>
          <AwardIcon />
        </ListRowIcon>
        <ListRowContent>
          <ListRowTitle>{t("Your certificate")}</ListRowTitle>
        </ListRowContent>
      </ListRowButton>
    </ListGroup>
  );
}
