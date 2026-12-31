"use client";

import { LazyGoalReveal } from "../frame/lazy-goal-reveal";
import { useRouter } from "../i18n/navigation";

export function HomeReveal({
  banner,
  ...props
}: Omit<React.ComponentProps<typeof LazyGoalReveal>, "header" | "titled" | "toLearn"> & {
  banner: React.ReactNode;
}) {
  const router = useRouter();

  return <LazyGoalReveal {...props} header={banner} toLearn={() => router.refresh()} />;
}
