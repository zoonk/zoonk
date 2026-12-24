"use client";

import { getJoinPath } from "@/lib/practice-paths";
import {
  ListRowButton,
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { CodeInput } from "@zoonk/ui/components/code-input";
import { HashIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";

/** For whoever comes second and has the other phone's code in front of them. */
export function EnterCode({ company }: { company: string }) {
  const t = useExtracted();
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);

  return isOpen ? (
    <div className="py-3">
      <CodeInput
        aria-label={t("The code on your colleague’s phone")}
        autoFocus
        onComplete={(code: string) => router.push(getJoinPath({ code, company }))}
      />
    </div>
  ) : (
    <ListRowButton onClick={() => setIsOpen(true)}>
      <ListRowIcon>
        <HashIcon />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle>{t("I have a code")}</ListRowTitle>
      </ListRowContent>
    </ListRowButton>
  );
}
