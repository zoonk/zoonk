import { Page } from "@zoonk/learn/_components/page";
import { LearnPageBar } from "@zoonk/learn/shell/learn-bar";
import { PERSON_MARK_CLASS } from "@zoonk/learner-web/people/person-header";
import { ProfileHeader } from "@zoonk/learner-web/profile/profile-header";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { cn } from "@zoonk/ui/lib/utils";
import { PERSON_WORDS_CLASS } from "@zoonk/ui/patterns/person-page/timeline";

const ROWS = ["one", "two", "three"];

export function TabSkeleton() {
  return (
    <div aria-busy="true" className="max-w-form flex w-full flex-col gap-7">
      {ROWS.map((row) => (
        <div className={cn("relative flex flex-col gap-2 py-1", PERSON_WORDS_CLASS)} key={row}>
          <Skeleton className="h-3.5 w-32 rounded-sm" />
          <Skeleton className="hidden h-3.5 w-16 rounded-sm sm:absolute sm:inset-s-0 sm:bottom-1 sm:block" />
          <Skeleton className="h-4 w-48 max-w-full rounded-sm" />
        </div>
      ))}
    </div>
  );
}

export function ProfileSkeleton() {
  return (
    <div aria-busy="true" className="contents">
      <LearnPageBar back={{ href: "/learn" }} />
      <Page className="gap-6">
        <ProfileHeader
          facts={<Skeleton className="my-0.5 h-3.5 w-40 rounded-sm" />}
          headline={<Skeleton as="span" className="my-1 h-4 w-56 max-w-full rounded-sm" />}
          line={<Skeleton as="span" className="my-1 h-4 w-72 max-w-full rounded-sm" />}
          mark={<Skeleton className={cn(PERSON_MARK_CLASS, "rounded-full")} />}
          name={<Skeleton className="my-0.5 h-7.5 w-44 rounded-md" />}
        />
        <Skeleton className="h-7.5 w-72 max-w-full rounded-md" />
        <TabSkeleton />
      </Page>
    </div>
  );
}
