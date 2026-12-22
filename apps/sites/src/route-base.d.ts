// oxlint-disable-next-line import/no-unassigned-import -- Makes this file a module, so the declaration below adds to the package's instead of replacing it.
import "@zoonk/learner-web/i18n/navigation";

declare module "@zoonk/learner-web/i18n/navigation" {
  /** Every route here starts with the site's host, which the proxy adds. */
  // oxlint-disable-next-line typescript/consistent-type-definitions -- Only an interface merges with the package's.
  interface AppRouteBase {
    path: "/host";
  }
}
