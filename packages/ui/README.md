# Zoonk UI

Reusable UI elements for our applications. We follow the standards set by [components.build](https://www.components.build/) when building these elements. They are organized into the following categories:

- Components (`@zoonk/ui/components/button`): styled, reusable units that add visual design to primitives.
- Patterns (`@zoonk/ui/patterns/buttons/submit-button`): compositions of components and hooks that solve one UI problem, such as inline form errors or confirming a destructive action. Primitives usually come from Radix UI or Base UI.
- Hooks (`@zoonk/ui/hooks/use-mobile`) and [UI helpers](../../AGENTS.md#architecture-shared-by-all-workspaces) such as keyboard shortcuts and class merging.
- [Styles](./src/styles/README.md)

## Adding new elements

When adding new elements to this package, prefer using [shadcn/ui](https://ui.shadcn.com/) or [Kibo UI](https://www.kibo-ui.com/), if what we need is available there. If not, we can build our own custom elements.

## CSS

Always use [Tailwind CSS](https://tailwindcss.com/) for styling and make sure to use our [design tokens](https://www.components.build/design-tokens) from our [globals.css file](./src/styles/globals.css).
