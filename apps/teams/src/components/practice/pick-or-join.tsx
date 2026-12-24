"use client";

import { getJoinPath } from "@/lib/practice-paths";
import {
  ListGroup,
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

export function PickOrJoin({
  children,
  company,
  title,
}: {
  children: React.ReactNode;
  company: string;
  title: string;
}) {
  const t = useExtracted();
  const router = useRouter();
  const [hasCode, setHasCode] = useState(false);

  const codeTitle = t({
    description: "A field for the code that joins a practice a colleague started.",
    message: "The code on your colleague’s phone",
  });

  if (hasCode) {
    return (
      <>
        <h1 className="text-title text-balance">{codeTitle}</h1>
        <CodeInput
          aria-label={codeTitle}
          autoFocus
          onComplete={(code: string) => router.push(getJoinPath({ code, company }))}
        />
      </>
    );
  }

  return (
    <>
      <h1 className="text-title text-balance">{title}</h1>
      <ListGroup>
        <ListRowButton onClick={() => setHasCode(true)}>
          <ListRowIcon>
            <HashIcon />
          </ListRowIcon>
          <ListRowContent>
            <ListRowTitle>
              {t({
                description: "Row for whoever joins a practice a colleague started.",
                message: "I have a code",
              })}
            </ListRowTitle>
          </ListRowContent>
        </ListRowButton>
        {children}
      </ListGroup>
    </>
  );
}
