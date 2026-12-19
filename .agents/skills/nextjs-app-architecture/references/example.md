# Reference app: Next Beats

Next Beats is a music player built with Cache Components and Partial Prefetching. Open a track from the library to see the track header and the recommendations load in separate boundaries. [Live demo](https://next-beats.dev) · [Source](https://github.com/nextjs/next-beats)

For the reasoning behind this architecture, read [Component Architecture for React Server Components](https://aurorascharff.no/posts/component-architecture-for-react-server-components/). The skill's target is the same shape: pages describe layout and loading; feature components own server reads; route params become IDs before they reach components.

## Invariant → where to see it

| Invariant | File(s) |
| --------- | ------- |
| 1. Pages compose, never fetch | [`app/(app)/search/page.tsx`](https://github.com/nextjs/next-beats/blob/5879cf78d0feb7487bb70a9cc9e984bda5497db1/app/%28app%29/search/page.tsx), [`app/(app)/genre/[genre]/page.tsx`](https://github.com/nextjs/next-beats/blob/5879cf78d0feb7487bb70a9cc9e984bda5497db1/app/%28app%29/genre/%5Bgenre%5D/page.tsx) — import feature components, place `<Suspense>`, no queries. |
| 2. Pages stay synchronous (`params.then` / `searchParams.then`) | [`app/(app)/track/[id]/page.tsx`](https://github.com/nextjs/next-beats/blob/5879cf78d0feb7487bb70a9cc9e984bda5497db1/app/%28app%29/track/%5Bid%5D/page.tsx), `app/(app)/genre/[genre]/page.tsx`, `app/(app)/search/page.tsx`. |
| 3. Feature components receive IDs, not route props | Track/genre pages resolve `params` / `searchParams` and pass `id`, `genre`, or parsed values into feature components. |
| 4. Async server component default; `'use client'` on leaves | Server: `features/track/components/discover.tsx`, `most-played.tsx`. Client leaves: [`features/track/components/track-interactions.tsx`](https://github.com/nextjs/next-beats/blob/5879cf78d0feb7487bb70a9cc9e984bda5497db1/features/track/components/track-interactions.tsx), `play-button.tsx`. |
| 5. Page owns Suspense; feature owns skeleton | Pages place the boundary (e.g. `app/(app)/genre/[genre]/page.tsx`); features export the skeleton (below). |
| 6. Skeleton in the same file, at the end | [`features/track/components/track-row.tsx`](https://github.com/nextjs/next-beats/blob/5879cf78d0feb7487bb70a9cc9e984bda5497db1/features/track/components/track-row.tsx) (`TrackRow` … `TrackListSkeleton`), `features/genre/components/genre-card.tsx`. |
| 7. `<domain>-queries.ts` (`server-only`) / `<domain>-actions.ts` (`'use server'`) | [`features/track/track-queries.ts`](https://github.com/nextjs/next-beats/blob/5879cf78d0feb7487bb70a9cc9e984bda5497db1/features/track/track-queries.ts), [`features/playlist/playlist-actions.ts`](https://github.com/nextjs/next-beats/blob/5879cf78d0feb7487bb70a9cc9e984bda5497db1/features/playlist/playlist-actions.ts). |
| 8. Feature folders follow product ownership | `toggleFavorite` stays in [`features/track/track-actions.ts`](https://github.com/nextjs/next-beats/blob/5879cf78d0feb7487bb70a9cc9e984bda5497db1/features/track/track-actions.ts); entity queries such as `searchTracks` and `searchPlaylists` stay with their domains, while `features/search/components/` owns the cross-domain search experience. |
| 9. Client components import actions directly | `features/track/components/track-interactions.tsx` imports `toggleFavorite` directly. |

## Supporting patterns

| Pattern | File |
| ------- | ---- |
| Error boundary on `catchError` (`ErrorInfo` `retry`) | `components/ui/error-boundary.tsx` |
| `useOptimistic` for an unlikely-to-fail toggle | `features/track/components/track-interactions.tsx` |
| Action-prop / `*Action` convention + confirm dialog | `features/playlist/components/playlist-interactions.tsx`, `components/ui/confirm-dialog.tsx` |
| `useFormStatus` submit button | `components/ui/button.tsx` |
| `useActionState` inline field errors | `features/user/components/sign-in-form.tsx` |
| Client-owned live data via a provider (not `<Poller>`) | `providers/player-provider.tsx` → `components/now-playing-bar.tsx` |
| `use()` on an unresolved promise prop | `features/playlist/components/add-to-playlist-menu.tsx` |
| Runtime loading sequence | [Recommendations component](https://github.com/nextjs/next-beats/blob/5879cf78d0feb7487bb70a9cc9e984bda5497db1/features/track/components/track-row.tsx) awaits `navigation()` before its query. The [track-page test](https://github.com/nextjs/next-beats/blob/5879cf78d0feb7487bb70a9cc9e984bda5497db1/tests/track-page.spec.ts) checks that the title is visible while recommendations are deferred, then checks that recommendations appear after `instant()` releases the navigation. |
| Purpose-named `components/scripts/` subfolder | `components/scripts/` |

The source links point to the revision used for this walkthrough. Check the installed Next.js version before transferring a framework API to another app.
