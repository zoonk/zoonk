import { type CurrentSchool, getCurrentSchool } from "@/lib/current-school";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";
import { SchoolOnly } from "../app/school-only";
import { AddLink } from "./add-link";

type Add = { can: (areas: CurrentSchool["areas"]) => boolean; href?: string };

async function AddSomebody({ can, href }: Add) {
  const current = await getCurrentSchool();
  return current && can(current.areas) ? <AddLink href={href} /> : null;
}

/** One kind of people a school has, behind its door in School. */
export async function PeoplePage({
  add,
  title,
  ...list
}: {
  /** Who may add one of them, and where. */
  add: Add;
  title: string;
} & Pick<React.ComponentProps<typeof SchoolOnly>, "can" | "children" | "next">) {
  const t = await getExtracted();

  return (
    <PlaceChildPage
      action={
        <Suspense fallback={null}>
          <AddSomebody {...add} />
        </Suspense>
      }
      back={{
        href: "/people",
        label: t({
          description: "[school] Everybody at a school: its classes, students, families and staff.",
          message: "School",
        }),
      }}
      title={title}
    >
      <Suspense fallback={<Skeleton className="h-64 rounded-xl" />}>
        <SchoolOnly {...list} />
      </Suspense>
    </PlaceChildPage>
  );
}
