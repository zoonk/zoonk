"use client";

import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { GoalErrorAlert } from "@zoonk/learn/onboarding/entry/goal-error";
import { useSendProblem } from "@zoonk/learner-web/company/problem-start";
import { useSignUpHref } from "@zoonk/learner-web/components/learn/use-sign-up-href";
import { safeAsync } from "@zoonk/utils/error";
import { BookOpenIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";

type Starter = {
  id: string;
  /** Null until its lessons are named. */
  lessons?: number | null;
  title: string;
};

function capitalize(title: string): string {
  return title.charAt(0).toUpperCase() + title.slice(1);
}

/** What people learn to do with what the company makes; a press starts there, with nothing to type. */
export function StarterList({
  companySlug,
  starters,
}: {
  companySlug: string;
  starters: readonly Starter[];
}) {
  const t = useExtracted();
  const signUpHref = useSignUpHref();
  const { error, fail, send } = useSendProblem({ companySlug });
  const [pressed, setPressed] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();

  return (
    <div className="flex flex-col gap-3">
      <ListGroup>
        {starters.map(({ id, lessons, title }) => (
          <ListRowButton
            aria-busy={(busy && pressed === id) || undefined}
            disabled={busy}
            key={id}
            onClick={() => {
              setPressed(id);

              startTransition(async () => {
                const { error: broke } = await safeAsync(() => send({ problemId: id }));

                if (broke) {
                  fail();
                }
              });
            }}
          >
            <ListRowIcon>
              <BookOpenIcon />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>{capitalize(title)}</ListRowTitle>
            </ListRowContent>
            {lessons ? (
              <ListRowTrailing>
                {t("{count, plural, one {# lesson} other {# lessons}}", { count: lessons })}
              </ListRowTrailing>
            ) : null}
          </ListRowButton>
        ))}
      </ListGroup>
      <GoalErrorAlert error={error} signUpHref={signUpHref} />
    </div>
  );
}
