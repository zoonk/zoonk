# Web UI

This guidance applies to React and Next.js UI across apps and shared packages, including `packages/ui`, `packages/player`, and React leaves in `packages/core`. Native Apple and Android UI follow their platform instructions. Read the file for what you're changing:

| When you're changing                                                                                 | Read                                            |
| ---------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| What renders on the server, Suspense, skeletons, the first paint, a part that needs the browser      | [Rendering](web-rendering.md)                   |
| A link, prefetching, what a tap shows while its page loads                                           | [Links](web-links.md)                           |
| The app's frame (sidebar, bars, tab bar), which layout a page lives in, a page that needs an account | [Frame](web-frame.md)                           |
| A button that sends a request, a form, a text field, a Server Action, state kept across a resize     | [Actions](web-actions.md)                       |
| Translated copy in web code: `getExtracted`, plurals, message ids, client catalogs                   | [Localization](web-localization.md)             |
| How a screen looks, reads or behaves                                                                 | [zoonk-design](../skills/zoonk-design/SKILL.md) |

## Components

- Before writing a component, [find the piece that exists](../skills/zoonk-design/SKILL.md#find-the-piece-before-you-build-one). A piece another surface could draw lives in a package from the start, exported: the learn kit (`packages/learn/src`, which the player imports) for learning behavior or product words, [`@zoonk/ui`](../../AGENTS.md#architecture-shared-by-all-workspaces) for the underlying controls. An app keeps only its routes' compositions.
- Create or refactor reusable React UI as [compound components](../skills/zoonk-compound-components/SKILL.md), and keep domain compositions free to assemble those primitives.
- Define repeated accessibility IDs once as `*_ID` constants, shared across files when necessary.
- Preserve Next.js typed routes with literal hrefs or `as const`; never cast values to `Route`. Custom link wrappers should use a generic `Route<Href> | URL` prop.
- A new page about the product joins a group in its app's `markdown-site.ts`, and the build does the rest: from the HTML it just wrote, it makes the page's Markdown for AI agents and its line in `llms.txt`, and it fails on a public page no group has ([page-markdown](../../packages/page-markdown/src/write-markdown.ts)). Example screens stay out when they're in a `Scene`; `data-markdown="skip"` leaves out anything else that only makes sense drawn.
