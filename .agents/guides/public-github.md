# What can go public

- **Put performance results in the PR description.** Show the measurements side by side, including the difference and how you measured it. SQL statements per load, median latency, bytes and requests per action are useful even when measured in production. Page sizes and batch limits describe how the code works too.
- **Keep actual data in private chat.** Leave out user data, analytics, total users, courses and other content, signups, engagement and business figures. This includes realistic sample reports. If a change fixes a report, describe the behavior or use a tiny invented example. If it speeds up a report, show the speedup and omit the report's contents.
- **Inspect what you send.** Check titles, bodies, links, logs, filenames and attachments before posting or editing. Open each screenshot and play each video through with audio. Keep internal dashboards, sensitive operational details, personal content and secrets out of posts and CI artifacts. Recapture with synthetic data or omit unsafe media.

Run `pnpm public:check < draft.md` on the final text, including inline comments. It catches common patterns. Check the content yourself on every route, including T3 Code, connectors, `gh api` and the browser, since hooks can be bypassed and text checks can't inspect attachments.
