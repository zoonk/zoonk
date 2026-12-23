# Dashboard

The screens where a team runs its courses, for any Next.js app with a team behind it. `apps/sites` mounts them for companies.

Like `@zoonk/learner-web`, the package brings its route views, Server Actions and words. `@zoonk/core` owns every rule and reads whose team it is from the request, so nothing here takes an acting person or a team from the browser. It never imports an app, reads a host or an environment variable, or asks which app it's in (`scripts/verify/package-imports.test.mts`).
