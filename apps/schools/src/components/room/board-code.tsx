"use client";

import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { LetterCode } from "../enter/letter-code";

export function BoardCode({ isWrong = false }: { isWrong?: boolean }) {
  const t = useExtracted();
  const router = useRouter();
  const [code, setCode] = useState("");
  const label = t("Type the code on your phone");

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 px-4 text-center">
      <h1 className="sr-only">{label}</h1>
      <div className="flex w-full max-w-sm justify-center lg:scale-[2]">
        <LetterCode
          autoFocus
          code={code}
          isWrong={isWrong && code === ""}
          label={label}
          onChange={setCode}
          onComplete={(typed) => router.replace(`/board/${typed}`)}
        />
      </div>
      <p className="text-destructive-text min-h-12 text-base lg:mt-16 lg:text-2xl" role="status">
        {isWrong && code === "" && t("That code isn’t right, or it’s from another day.")}
      </p>
    </main>
  );
}
