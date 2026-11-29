# TypeScript and JavaScript

Use these conventions for TypeScript and JavaScript in apps, packages, and repository scripts.

- Keep array callbacks trivial: extract branching or multi-step logic into named helpers. Split distinct responsibilities into separate files or an internal `_utils/` folder.
- Do not compute values with `let` and reassignment. Use helpers with early returns; use `[condition && value, ...].filter(Boolean)` for conditional arrays.
- Functions with multiple domain parameters take one named object parameter; framework callbacks and React `cache` functions may use positional arguments to preserve their contracts and memoization.
- Preserve independent async work in `Promise.all` or `Promise.allSettled`; do not introduce waterfalls. Avoid holding an unawaited promise merely to overlap work when direct `Promise.all` expresses it clearly.
- Use `safeAsync` where an operation needs explicit error handling. Let errors propagate when the owning boundary must handle them; do not turn infrastructure failures into successful empty results.
- Prefer static imports. When moving symbols, update callers to the new file without compatibility re-exports or redundant aliases.
- A firing lint rule is a lead to change the code, not to switch the rule off. `no-await-in-loop` usually means independent work that should run in `Promise.all` or one batched query. Suppress a rule only when the code truly can't comply, with a `-- reason` that says why.
- Fix Knip reachability and cleanup problems; do not silence them with ignores, entry patterns, or `@public` unless the export is an intentionally supported external API.
