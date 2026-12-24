"use client";

import { buildAcademyAction } from "@/lib/setup-actions";
import { type AcademyMaterial } from "@zoonk/core/brands/pages/get-academy-material";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { ChangeSaveError } from "@zoonk/learn/_components/save-error";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
import { type Company } from "../dashboard/sources/website-mark";
import { FinishLater } from "./finish-later";
import { MaterialList, useSendFiles } from "./material-list";
import { SetupScreen } from "./setup-screen";

/**
 * What another website sells decides which courses there are, and it's known within seconds. The rest
 * of its pages are read while the academy is being built.
 */
function isFindingProducts({ sources }: AcademyMaterial): boolean {
  return sources.some(
    ({ readAt, reading, website }) =>
      reading && website !== null && !website.isMain && readAt === null,
  );
}

/** What else we should read before the academy is written. The website alone is enough. */
export function MaterialStep({
  company,
  material,
}: {
  company: Company;
  material: AcademyMaterial;
}) {
  const t = useExtracted();
  const router = useRouter();
  const files = useSendFiles();
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();

  function build() {
    setFailed(false);

    startTransition(async () => {
      const { data } = await safeAsync(buildAcademyAction);

      if (data?.status === "building") {
        router.refresh();
        return;
      }

      setFailed(true);
    });
  }

  return (
    <SetupScreen
      actions={
        <EnterButton
          busy={pending}
          className="grow lg:grow-0"
          disabled={files.sending.length > 0 || isFindingProducts(material)}
          onClick={build}
          size="lg"
        >
          {t({
            description:
              "The button that has a company's courses written from its website and everything it added.",
            message: "Build my academy",
          })}
        </EnterButton>
      }
      end={<FinishLater />}
      line={t({
        description:
          "Under “What else should we read?”: nothing more is needed, and what a company adds makes its courses better.",
        message: "Your website is enough. More makes better courses.",
      })}
      note={failed && <ChangeSaveError />}
      step="sources"
      title={t({
        description:
          "Title over a company's websites, files and guides that we read before writing its courses.",
        message: "What else should we read?",
      })}
      wide
    >
      <MaterialList company={company} files={files} material={material} />
    </SetupScreen>
  );
}
