import { getCurrentSchool } from "@/lib/current-school";
import { getSignedInPerson } from "@/lib/signed-in-person";
import { type AppHref } from "@zoonk/learner-web/lib/auth/login-href";
import { notFound } from "next/navigation";
import { SignInGate } from "./sign-in-gate";

type CurrentSchool = NonNullable<Awaited<ReturnType<typeof getCurrentSchool>>>;

/** What only a school's own people see, for whoever may open it. It answers as a page that isn't there for the rest. */
export async function SchoolOnly({
  can,
  children,
  next,
}: {
  can: (areas: CurrentSchool["areas"], school: CurrentSchool["school"]) => boolean;
  children: (current: CurrentSchool) => React.ReactNode;
  next: AppHref;
}) {
  const [person, current] = await Promise.all([getSignedInPerson(), getCurrentSchool()]);

  if (!person) {
    return <SignInGate next={next} />;
  }

  return current && can(current.areas, current.school) ? children(current) : notFound();
}
