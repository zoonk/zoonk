import { SignInGate } from "@/components/app/sign-in-gate";
import { type ShownSchool } from "@/components/family/school-line";
import { mustBeId } from "@/lib/must-be-id";
import { getChildren } from "@zoonk/core/schools/families/get-family";
import { type FamilyChild } from "@zoonk/core/schools/families/list-children";
import { getMySchools } from "@zoonk/core/schools/schools/my-schools";
import { PendingTitle, PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { type AppHref } from "@zoonk/learner-web/lib/auth/login-href";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

/** One of the reader's own children, and the clock and mark of the school they go to. */
export type OwnChild = { child: FamilyChild; school: ShownSchool | undefined; timeZone: string };

type Props = {
  renderPage: (own: OwnChild) => React.ReactNode;
  params: Promise<{ personId: string }>;
  /** The page's own address, to come back to after signing in. */
  toPath: (personId: string) => AppHref;
};

async function Own({ params, renderPage, toPath }: Props) {
  const { personId } = await params;

  mustBeId(personId);

  const [children, mine] = await Promise.all([getChildren(), getMySchools()]);

  if (children.status === "signedOut") {
    return <SignInGate next={toPath(personId)} />;
  }

  const child =
    children.status === "ready" ? children.data.find(({ id }) => id === personId) : undefined;

  if (!child) {
    notFound();
  }

  const school = mine?.schools.find(({ id }) => id === child.schoolId);
  return renderPage({ child, school, timeZone: school?.timeZone ?? "UTC" });
}

/** A family's page about one child, which only their own adults open. */
export async function ChildPageFrame(props: Props) {
  const t = await getExtracted();

  return (
    <Suspense
      fallback={
        <PlaceChildPage back={{ href: "/today", label: t("Today") }} title={<PendingTitle />}>
          <Skeleton aria-hidden="true" className="h-60 rounded-xl" />
        </PlaceChildPage>
      }
    >
      <Own {...props} />
    </Suspense>
  );
}
