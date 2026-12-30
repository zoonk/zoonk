import { Page } from "@zoonk/learn/_components/page";
import { LearnPageBar } from "@zoonk/learn/shell/learn-bar";
import { PERSON_MARK_CLASS } from "@zoonk/learner-web/people/person-header";
import { ProfileHeader } from "@zoonk/learner-web/profile/profile-header";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { cn } from "@zoonk/ui/lib/utils";

const ROWS = ["one", "two", "three"];

export function TabSkeleton() {
  return (
    <div aria-busy="true" className="max-w-form flex w-full flex-col gap-8 sm:gap-10">
      {ROWS.map((row) => (
        <div className="flex gap-4 sm:gap-5" key={row}>
          <Skeleton className="size-12 shrink-0 rounded-[22%] sm:size-14" />
          <div className="flex flex-1 flex-col gap-2 pt-0.5">
            <Skeleton className="h-3.5 w-32 rounded-sm" />
            <Skeleton className="h-5 w-52 max-w-full rounded-sm" />
          </div>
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
          facts={<Skeleton className="h-4 w-40 rounded-sm" />}
          mark={<Skeleton className={cn(PERSON_MARK_CLASS, "rounded-full")} />}
          name={<Skeleton className="h-8 w-44 rounded-md" />}
        />
        <Skeleton className="h-7.5 w-72 max-w-full rounded-md" />
        <TabSkeleton />
      </Page>
    </div>
  );
}
