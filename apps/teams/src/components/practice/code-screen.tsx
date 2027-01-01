"use client";

import { getCompanyPath } from "@/lib/company-paths";
import { getJoinPath } from "@/lib/practice-paths";
import { TaskFrame } from "@zoonk/learn/shell/task-frame";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { CodeInput } from "@zoonk/ui/components/code-input";
import { useExtracted } from "next-intl";

/** Whoever scans the other phone never needs it: this is for a colleague who can't. */
export function CodeScreen({ company }: { company: string }) {
  const t = useExtracted();
  const router = useRouter();

  const title = t({
    description: "A field for the code that joins a practice a colleague started.",
    message: "The code on your colleague’s phone",
  });

  return (
    <TaskFrame exitHref={getCompanyPath(company, "/practice")}>
      <h1 className="text-title text-balance">{title}</h1>
      <CodeInput
        aria-label={title}
        autoFocus
        onComplete={(code: string) => router.push(getJoinPath({ code, company }))}
      />
    </TaskFrame>
  );
}
