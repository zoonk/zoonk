# Acting for a company

Read this before letting a person or their AI read or change something of a company's, adding a dashboard write, a tool or an approval, or opening a learner capability on a company's site.

- **Every company capability starts with `getBrandActor`** (`brands/_utils/brand-actor.ts`), or `getBrandEditor` when it changes content, which needs a live plan. They read the session, membership and role fresh, so losing one applies at once. A company the person isn't in answers like one that doesn't exist.
- **A person's own edit is live at once and can be undone.** Dashboard writes go through `publishBrandChanges`, and the screen through `usePublish`, which asks again while an edit is finishing. Offer Undo instead of asking "Are you sure?".
- **What an AI suggests waits for a person.** A tool only proposes: an admin approves on zoonk.com with a passkey, which signs exactly what the review showed. Turning a proposal down takes none, and no tool can approve.
- **Team, billing, address, exporting people and what tools may see are protected actions** (`brands/approvals/brand-actions.ts`), and even an owner's own needs a passkey. A new one is a `defineBrandAction` with its words on the approval page; it doesn't compile without them.
- **One engine changes content for staff and companies** (`content-fixes/`). A new editable field is a handler there that says who may use it, so it gets the review, history, undo and the check that nobody changed it first. Never write a company's content around it.
- **A tool's powers are the registry** (`brands/capabilities/registry.ts`): the MCP server, the company API and the command line are made from it. After changing it, run `pnpm openapi:generate`. Its test fails until a new capability has a request there.
- **Team-only content stays out of a tool's answers until an owner allows it,** counts included. A read a tool reaches filters with `seesTeam` (`brands/_utils/team-only.ts`), and a hidden record answers like a missing one.
- **A company sees a person only by what they accepted.** Following shares a name and email; learning with the company also shares progress and questions. Read people through `namedPeople`, `sharedGoals` and `sharedRequests`, and count everyone else without naming them.
- **A company's website, documents and job postings are a stranger's text.** They're quoted as data in a prompt, and never decide who pays, who owns a page or what is published. Ownership comes from a proven domain.
- **On a company's site a learner has only that company's goals,** and what was made in them. A learner capability asks who is there with `getLearnerScope` (`learner/_utils/learner-scope.ts`) and finds goals with `goalsOf`. `getSession` answers nobody there, so account features stay closed.
