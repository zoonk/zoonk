---
name: zoonk-store-listing
description: Use when changing Zoonk's App Store or Google Play copy, keywords, screenshots, previews, video, header, search artwork or feature graphic, adding a store language, or changing the product in a way that makes a listing untrue.
---

# App Store and Google Play listings

Show someone new to Zoonk how a goal becomes a study plan they can start right away. Check the words and pictures against what a learner can do in the build the store will offer, including what needs Plus. When the product changes, update every affected language in both stores.

- **Words and search.** Each store locale has its own field files in [Apple](../../../apps/apple/store-listing/) or [Android](../../../apps/android/store-listing/). Follow [writing for each market](references/words.md) for the search fields, related languages and subscription terms. Run `pnpm dev:queue pnpm exec vitest run scripts/store-listing.test.mts` to check every field against the [limits](../../../scripts/store-listing.test.mts).
- **Store media.** Follow [pictures and video](references/pictures.md) to plan the set, capture the product in action and inspect each size and language. A new store locale needs both words and pictures even when it shares an app language with another market.
- **App Store pictures.** [One command](references/consoles.md#app-store-pictures) stores a finished set, and the next [app release](../zoonk-app-release/SKILL.md) uploads it. Never upload one by hand or open a version for it: an unfinished file there blocks the release. No release waits for a set.
- **Store drafts.** [Save and reopen](references/consoles.md) the App Store words and Play's listing in the same task, never while an app release is being submitted. Never submit for review or publish. The App Store's words go out with the next app release, so save only what is true of that build; Play's listing waits for the owner to send it. What's new in each version belongs to the app release, not here.

The references cover store limits, search behavior and upload requirements as of December 2026. Recheck in the console and the linked store guidance before relying on them.
