import { type AppRoute, useRouter } from "@zoonk/learner-web/i18n/navigation";
import { useEffect, useRef, useState, useTransition } from "react";

/** What someone types to find something, put in the page's address once they pause, so going back finds it. */
export function useTypedQuery<Href extends string>({
  getPath,
  pauseMs,
  query,
}: {
  getPath: (query: string) => AppRoute<Href>;
  pauseMs: number;
  query: string;
}) {
  const router = useRouter();
  const [typed, setTyped] = useState(query);
  const [isPending, startTransition] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  const type = (next: string) => {
    setTyped(next);
    clearTimeout(timer.current);

    timer.current = setTimeout(() => {
      startTransition(() => {
        router.replace(getPath(next.trim()), { scroll: false });
      });
    }, pauseMs);
  };

  return { isPending, type, typed };
}
