"use client";

import { type ComponentProps, Suspense, lazy } from "react";

const EmailSignupFormBody = lazy(() =>
  import("./email-signup-form-body").then((module) => ({ default: module.EmailSignupFormBody })),
);

/**
 * A footer form nobody reaches on the first screen: the server draws it whole, and its field's code
 * loads after the page's own instead of with it.
 */
export function EmailSignupForm(props: ComponentProps<typeof EmailSignupFormBody>) {
  return (
    <Suspense fallback={null}>
      <EmailSignupFormBody {...props} />
    </Suspense>
  );
}
