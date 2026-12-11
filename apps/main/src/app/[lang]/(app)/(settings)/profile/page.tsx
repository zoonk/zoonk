import { SectionPageHeader } from "@/components/learn/section-page";
import { getSession } from "@zoonk/core/users/get-session";
import { Page } from "@zoonk/learn/_components/page";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { PageStyles } from "@zoonk/ui/page-styles/page-styles-root";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";
import { ProtectedSection } from "../_components/protected-section";
import { PREVIEW_FRAME_CLASS, PROFILE_FORM_CLASS } from "./certificate-name-preview";
import { PasskeysSection } from "./passkeys-section";
import { ProfileForm } from "./profile-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return { description: t("Your name, username and account on Zoonk."), title: t("Profile") };
}

async function ProfileContent() {
  const session = await getSession();

  return (
    <ProtectedSection next="/profile">
      <ProfileForm
        defaultName={session?.user.name ?? ""}
        defaultUsername={session?.user.username ?? ""}
      >
        <PasskeysSection />
      </ProfileForm>
    </ProtectedSection>
  );
}

async function ProfileSkeleton() {
  const t = await getExtracted();

  return (
    <>
      <div className={PROFILE_FORM_CLASS}>
        <div className={PREVIEW_FRAME_CLASS}>
          <Skeleton className="aspect-297/210 w-full rounded-md" />
        </div>
        <div className="flex flex-col gap-6">
          {[
            t({
              description: "[profile-or-buddy-name] Label for the learner’s profile name.",
              message: "Name",
            }),
            t("Username"),
          ].map((label) => (
            <div className="flex flex-col gap-3" key={label}>
              <span className="text-sm leading-snug font-medium">{label}</span>
              <Skeleton className="h-11 w-full rounded-lg" />
            </div>
          ))}
        </div>
      </div>
      <BottomBar>
        <BottomBarActions>
          <Skeleton className="h-11 w-full rounded-md sm:w-24" />
        </BottomBarActions>
      </BottomBar>
    </>
  );
}

export default async function ProfilePage() {
  const t = await getExtracted();

  return (
    <>
      <PageStyles file="[lang]/(app)/(settings)/profile/page.tsx" />
      <Page>
        <SectionPageHeader title={t("Profile")} />

        <Suspense fallback={<ProfileSkeleton />}>
          <ProfileContent />
        </Suspense>
      </Page>
    </>
  );
}
