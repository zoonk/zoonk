import { AuthDescription, AuthHeader, AuthTitle } from "@/components/auth-form";
import { AuthFrame } from "@/components/auth-frame";
import { mayOfferPasskey } from "@zoonk/core/users/passkeys";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { ScanFaceIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getCallbackHref, readRedirectTo } from "../../_utils/auth-redirect";
import { type CompanyFrame } from "../../_utils/company-frame";
import { getReturnAppUrl } from "../../_utils/return-app";
import { CreatePasskey } from "./create-passkey";

async function PasskeyOffer({ redirectTo }: { redirectTo: Promise<string | null> }) {
  const [returnTo, mayOffer] = await Promise.all([redirectTo, mayOfferPasskey()]);

  if (!mayOffer) {
    redirect(getCallbackHref(returnTo));
  }

  return <CreatePasskey redirectTo={returnTo} />;
}

function PasskeyOfferSkeleton() {
  return (
    <div aria-hidden="true" className="flex w-full flex-col gap-2">
      <Skeleton className="h-control w-full rounded-lg" />
      <Skeleton className="h-control w-full rounded-lg" />
    </div>
  );
}

/** The last step of signing up, for a browser that can make a passkey. */
export async function PasskeyScreen({
  frame,
  searchParams,
}: Pick<PageProps<"/auth/[locale]/passkey">, "searchParams"> & { frame?: CompanyFrame }) {
  const t = await getExtracted();
  const redirectTo = searchParams.then((params) => readRedirectTo(params.redirectTo));

  return (
    <AuthFrame
      appName={frame?.appName}
      appUrl={redirectTo.then(getReturnAppUrl)}
      logo={frame?.logo ?? <ScanFaceIcon aria-hidden="true" className="size-12" />}
    >
      <AuthHeader>
        <AuthTitle>
          {t({
            description:
              "A title that invites the learner, right after signing up, to set up a passkey.",
            message: "Log in faster next time",
          })}
        </AuthTitle>
        <AuthDescription>
          {t({
            description:
              "Under “Log in faster next time”, telling the learner how: with a passkey, right after signing up. A sentence that addresses them.",
            message: "Use your face, fingerprint or screen lock.",
          })}
        </AuthDescription>
      </AuthHeader>

      <Suspense fallback={<PasskeyOfferSkeleton />}>
        <PasskeyOffer redirectTo={redirectTo} />
      </Suspense>
    </AuthFrame>
  );
}
