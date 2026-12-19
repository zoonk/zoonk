# Next.js App Architecture Skill

Aurora Scharff’s preferred architecture for Next.js 16+ App Router apps. It draws on [Component Architecture for React Server Components](https://aurorascharff.no/posts/component-architecture-for-react-server-components/) and the [Next Beats music player](https://next-beats.dev).

Use the skill to build a new app, add or refactor a feature with this architecture, or audit existing routes against it. The architecture rules apply throughout the requested implementation. An audit reports deviations for review. The agent asks before expanding the work to unrelated features or an app-wide caching migration.

## Install

```bash
npx skills add aurorascharff/nextjs-app-architecture-skill
```

## Rules

- **Pages are synchronous compositors.** They don't fetch, they compose.
- **Async components fetch their own data.** Co-locate the read with the JSX.
- **Route props stop at the page.** Components receive IDs, slugs, parsed filters, or records — not raw `params` / `searchParams`.
- **Skeletons live next to their component.** Same file, exported alongside it.
- **Suspense boundaries go at the page level.** The page designs the loading sequence.
- **Client boundaries are leaf nodes.** Push `'use client'` as deep as it can go.

## Documentation

The references link to the published Next.js docs. For the APIs available in a particular app, use the docs bundled with its installed version. [AI Coding Agents guide](https://nextjs.org/docs/app/guides/ai-agents)

## References

The `SKILL.md` overview is always loaded; references split into two zones so the agent pulls only what the task needs.

**Core** (any RSC app):

- [`references/feature-folders.md`](references/feature-folders.md) — folder layout, naming, merging sub-concepts, action/query file naming.
- [`references/queries-actions.md`](references/queries-actions.md) — server-only queries, selective same-request dedup, server actions, validation, and cache/tag invalidation.
- [`references/components.md`](references/components.md) — async server components, skeletons without alias wrappers, client boundary, promise + `use()`, single-use helpers, polling.
- [`references/pages-suspense.md`](references/pages-suspense.md) — page composition, `PageProps` / `LayoutProps`, `params.then()`, Suspense placement, CLS prevention, error boundaries.
- [`references/testing.md`](references/testing.md) — end-to-end tests: the loading sequence with `instant()`, hidden routes, mutations.
- [`references/example.md`](references/example.md) — Next Beats source files and the test for its track-page loading sequence.

**Instant Apps** (opt-in, load only when optimizing for instant-feeling apps):

- [`references/instant-navigation.md`](references/instant-navigation.md) — `prefetch={true}`, the three render stages and their gates, validating navigations, hidden routes.
- [`references/cache-components.md`](references/cache-components.md) — `cacheComponents: true`, the static shell, which reads to cache, `'use cache'` variants, `cacheTag` / `cacheLife`, `updateTag` / `revalidateTag`, and `io()` vs `connection()`.
- [`references/single-page-applications.md`](references/single-page-applications.md) — SPA-style client caching and navigation patterns.
- [`references/ux-patterns.md`](references/ux-patterns.md) — `useOptimistic`, toasts, pending state via `data-pending`, destructive flows, the action-prop pattern, URL pagination, `useFormStatus`.

## Background reading

- [Component Architecture for React Server Components](https://aurorascharff.no/posts/component-architecture-for-react-server-components/)
- [Server and Client Component Composition in Practice](https://aurorascharff.no/posts/server-client-component-composition-in-practice/)
- [Building Design Components with Action Props using Async React](https://aurorascharff.no/posts/building-design-components-with-action-props-using-async-react/)
- [Error Handling in Next.js with catchError](https://aurorascharff.no/posts/error-handling-in-nextjs-with-catch-error/)
- [Avoiding Server Component Waterfall Fetching with React 19 cache()](https://aurorascharff.no/posts/avoiding-server-component-waterfall-fetching-with-react-19-cache/)

**Companion skill:** [React View Transitions](https://github.com/vercel-labs/agent-skills/tree/main/skills/react-view-transitions).

## License

MIT
