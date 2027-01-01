"use client";

import { useRoleName } from "@/components/people/role-name";
import { pickByChild } from "@/lib/pick-by-child";
import { switchSchoolAction } from "@/lib/switch-school-action";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { LearnLink } from "@zoonk/learn/learn-link";
import { WithPathname } from "@zoonk/learner-web/frame/with-pathname";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@zoonk/ui/components/dropdown-menu";
import { safeAsync } from "@zoonk/utils/error";
import { ChevronDownIcon, KeyRoundIcon, PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useTransition } from "react";

type MenuSchool = {
  color: string | null;
  crestUrl: string | null;
  id: string;
  name: string;
  /** The place's own word for whoever answers for a child, when they're one here. */
  family: string | null;
  roles: { name: string | null; role: string }[];
};

type ShownSchool = Pick<MenuSchool, "color" | "crestUrl" | "id" | "name">;

type Props = {
  /** Where a child studies, by child, when it isn't the one that's open. */
  childSchools: Partial<Record<string, ShownSchool>>;
  current: ShownSchool;
  /** False for a family's phone, which joins by what the school sends it. */
  hasAccount: boolean;
  /** A school opened here would be on its own, and a town's office wants one in the town, which our team adds. */
  isTown: boolean;
  schools: readonly MenuSchool[];
};

function SchoolOption({ school }: { school: MenuSchool }) {
  const nameRole = useRoleName();
  const jobs = school.roles.map(({ name, role }) => name ?? nameRole(role));
  const what = [...new Set(jobs), school.family].filter(Boolean).join(", ");

  return (
    <DropdownMenuRadioItem className="gap-3 py-2" closeOnClick value={school.id}>
      <CompanyMark
        className="size-8"
        color={school.color}
        logo={school.crestUrl}
        name={school.name}
      />
      <span className="flex min-w-0 flex-col">
        <span className="font-medium wrap-anywhere">{school.name}</span>
        {what && <span className="text-muted-foreground text-xs">{what}</span>}
      </span>
    </DropdownMenuRadioItem>
  );
}

function Menu({
  childSchools,
  current: opened,
  hasAccount,
  isTown,
  pathname,
  schools,
}: Props & { pathname: string | null }) {
  const t = useExtracted();
  const router = useRouter();
  const onFailed = useChangeSaveFailed();
  const [isSwitching, startTransition] = useTransition();
  const current = pickByChild(pathname, childSchools) ?? opened;

  function open(schoolId: string) {
    if (schoolId === current.id) {
      return;
    }

    startTransition(async () => {
      const { data } = await safeAsync(() => switchSchoolAction(schoolId, pathname ?? "/today"));

      if (data?.status === "ready") {
        router.push(data.href);
        // On the page they were already on, the menu and what it opens are still the other school's.
        router.refresh();
      } else {
        onFailed();
      }
    });
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-busy={isSwitching}
        className="hover:bg-muted/60 aria-expanded:bg-muted focus-visible:ring-ring/50 hit-area relative flex h-8 min-w-0 items-center gap-2.5 rounded-md px-1 outline-none focus-visible:ring-[3px] aria-busy:opacity-60 max-[20rem]:gap-1.5 lg:flex-1"
        title={current.name}
      >
        <CompanyMark
          className="size-7"
          color={current.color}
          logo={current.crestUrl}
          name={current.name}
        />
        <span className="lg:text-compact line-clamp-2 min-w-0 text-left text-sm leading-4 font-semibold tracking-tight lg:flex-1">
          {current.name}
        </span>
        <span className="sr-only">{t(", open another school")}</span>
        {/* With large text the name needs its room. */}
        <ChevronDownIcon
          aria-hidden="true"
          className="text-muted-foreground size-4 shrink-0 max-[20rem]:hidden"
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-72">
        <DropdownMenuRadioGroup
          onValueChange={(schoolId: string) => open(schoolId)}
          value={current.id}
        >
          {schools.map((school) => (
            <SchoolOption key={school.id} school={school} />
          ))}
        </DropdownMenuRadioGroup>
        {hasAccount && (
          <>
            <DropdownMenuSeparator />
            {!isTown && (
              <DropdownMenuItem render={<LearnLink href="/new" />}>
                <PlusIcon aria-hidden="true" />
                {t({
                  description: "Starts setting up the person's own school.",
                  message: "Add a school",
                })}
              </DropdownMenuItem>
            )}
            <DropdownMenuItem render={<LearnLink href="/join" />}>
              <KeyRoundIcon aria-hidden="true" />
              {t("I have a code")}
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Every school someone belongs to and what they are there. Opening another asks nothing. */
export function SchoolMenu(props: Props) {
  return <WithPathname>{(pathname) => <Menu {...props} pathname={pathname} />}</WithPathname>;
}
