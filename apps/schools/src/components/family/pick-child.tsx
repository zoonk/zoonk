import { SignInGate } from "@/components/app/sign-in-gate";
import { Door, Doors } from "@/components/look/doors";
import { getChildren } from "@zoonk/core/schools/families/get-family";
import { type FamilyChild } from "@zoonk/core/schools/families/list-children";
import { PersonFace } from "@zoonk/learn/_components/person-face";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { type AppHref } from "@zoonk/learner-web/lib/auth/login-href";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { Suspense } from "react";

type Pick = {
  /** Left out, all of them. */
  isOffered?: (child: FamilyChild) => boolean;
  /** This page's own address, to come back to after signing in. */
  path: AppHref;
  toPath: (personId: string) => string;
};

async function Children({ isOffered, path, toPath }: Pick) {
  const children = await getChildren();

  if (children.status !== "ready") {
    return <SignInGate next={path} />;
  }

  return (
    <Doors>
      {children.data
        .filter((child) => isOffered?.(child) ?? true)
        .map(({ fullName, id, name }) => (
          <Door
            art={<PersonFace isNamed person={{ id, name: fullName }} size="80cqw" />}
            key={id}
            open={{ href: toPath(id) }}
            title={name}
          />
        ))}
    </Doors>
  );
}

/** Asks somebody with several children which one it's about, by their faces. */
export function PickChildPage({
  back,
  title,
  ...pick
}: Pick & { back: { href: string; label: string }; title: string }) {
  return (
    <PlaceChildPage back={back} className="gap-7" measure="column" title={title}>
      <Suspense fallback={<Skeleton aria-hidden="true" className="h-40 rounded-xl" />}>
        <Children {...pick} />
      </Suspense>
    </PlaceChildPage>
  );
}
