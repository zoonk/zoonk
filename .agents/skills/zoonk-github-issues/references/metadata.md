# Type, priority, status and labels

Every new issue gets one type, a priority, the Todo status and at least one label, in GitHub's own fields.

## Type

Give every new issue one of the organization's issue types: `gh issue create --type <name>`, or `gh issue edit <number> --type <name>` for an existing one.

| Type        | Use for                                                                                                         |
| ----------- | --------------------------------------------------------------------------------------------------------------- |
| Bug         | Something doesn't do what it's meant to: an error, a wrong result, a broken screen.                             |
| Enhancement | Something does what it's meant to but should do more or better: weak UX, a missing capability, an idea.         |
| Task        | A specific piece of work: one part of an epic, or upkeep such as removing a workaround once a dependency ships. |
| Epic        | A parent that groups several issues for one large piece of work.                                                |

## Priority

Give every new issue a priority from its severity in GitHub's Priority issue field, not in a label or the body. Severity is the harm the problem does today, judged from what you verified: how many learners it reaches, how badly, and whether they can get around it. How hard the fix is doesn't change it, but production slowness and what the fix must change can raise it (below).

| Priority    | Severity                                                                                                                                                                 |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Urgent (P0) | Zoonk or a core flow, such as signing in, learning or paying, is down for most learners, or something does lasting harm right now, like losing data or running up costs. |
| High (P1)   | A core flow fails or gives a wrong result for some learners with no way around it, such as lost progress, a wrong grade or a wrong charge.                               |
| Medium (P2) | A problem learners can get around, a failure in a less-used flow, or UX that confuses them or costs them extra steps.                                                    |
| Low (P3)    | Cosmetic issues, rare edge cases, developer tooling and tests, and follow-ups such as removing a workaround once a dependency ships.                                     |

An issue whose fix changes an AI prompt, the database schema or how course content is generated, or makes content we already generated get regenerated, edited or reset, is at least High, whatever its severity. Every day it waits, more content is generated the old way and more learners study it, so its migration and regeneration keep growing.

Learners waiting longer than they should in production is at least High: a slow page, API call, cold start, lesson load or generation wait, on the web or in the apps, measured in production or on a production build of the code learners run, a throttled phone included. A learner who waits stops coming back, and every release and every new learner meets it again. A slowdown only developers or CI feel (dev servers, builds, test suites), one in Admin or in background work nobody waits on, or one nobody has measured stays where the table puts it.

When an issue sits between two levels, pick the lower one; priorities that drift up stop meaning anything. Set it right after creating the issue, with a rationale under 280 characters saying who it affects and how badly, or which floor it meets. Look up the field and option IDs, then set the value:

```sh
gh api graphql -f query='{ organization(login: "zoonk") { issueFields(first: 20) { nodes { ... on IssueFieldSingleSelect { id name options { id name } } } } } }' \
  --jq '.data.organization.issueFields.nodes[] | select(.name == "Priority")'

gh api graphql -f query='
  mutation($issueId: ID!, $fieldId: ID!, $optionId: ID!, $rationale: String!) {
    setIssueFieldValue(input: {issueId: $issueId, issueFields: [{fieldId: $fieldId, singleSelectOptionId: $optionId, rationale: $rationale}]}) {
      issue { url }
    }
  }' -f issueId="$(gh issue view <number> --repo zoonk/zoonk --json id --jq .id)" \
  -f fieldId=<field id> -f optionId=<option id> -f rationale="<who it affects and how badly>"
```

When updating an issue, change its priority only when what you learned changes its severity or shows it meets one of the floors above.

## Status

An issue's status is GitHub's own issue status, not a project's Status field. **Todo** means ready for anyone to take, **In progress** and **In review** mean someone is on it, and closing an issue sets **Done**, **Not planned** or **Duplicate** from how it closed. **Backlog**, which GitHub gives an issue filed on its website, means parked: scheduled runs leave it alone. Give every issue you file Todo right after creating it, and set In progress when you take one ([addressing an issue](../../zoonk-address-issue/SKILL.md#4-mark-them-in-progress)):

```sh
gh api graphql -f query='
  mutation($issueId: ID!, $statusId: ID!) {
    setIssueStatus(input: {issueId: $issueId, statusId: $statusId}) { issue { url status { name } } }
  }' -f issueId="$(gh issue view <number> --repo zoonk/zoonk --json id --jq .id)" \
  -f statusId="$(gh api graphql -f query='{ repository(owner: "zoonk", name: "zoonk") { planningStatuses(first: 20) { nodes { id name } } } }' \
    --jq '.data.repository.planningStatuses.nodes[] | select(.name == "<status>") | .id')"
```

Search finds issues by status (`gh api -X GET search/issues -f q='repo:zoonk/zoonk is:issue is:open status:Todo label:<label>'`), and the REST issue carries it as `status.name`; `gh issue list --json` can't read it.

## Labels

Give every new issue at least one label: one for each app or package the problem is in, named after its folder (such as `main`, `apple`, `android`, `core` or `learn`), `testing` instead of the app or package label when the fix is only in tests, fixtures or test helpers, or `tooling` for root scripts, local checks and agent tooling. List them with `gh label list --repo zoonk/zoonk --limit 200`, check how recent issues about the same code are labeled, and pass each with `--label <name>`, or `gh issue edit <number> --add-label <name>` for an existing issue. Skip labels for an app or package that's no longer in the repo.

When no label fits, create the one the issue needs, not a set of them:

- Name it after the app or package folder, with no prefix or `:area` suffix (such as `mailbox` or `i18n`).
- Give it its group's color:

| Group               | Color    | Examples                                                             |
| ------------------- | -------- | -------------------------------------------------------------------- |
| External apps       | `1d76db` | `api`, `blog`, `main`                                                |
| Mobile apps         | `d97706` | `android`, `apple`                                                   |
| Internal apps       | `8a63d2` | `admin`, `cli`, `evals`, `mailbox`, `playground`                     |
| Production packages | `0e8a16` | `ai`, `auth`, `core`, `db`, `i18n`, `learn`, `player`, `ui`, `utils` |
| Tooling             | `6e7781` | `e2e`, `oxlint-plugin`, `testing`, `tooling`, `tsconfig`             |

- Describe what it covers in a few words.

```sh
gh label create <name> --repo zoonk/zoonk --color <hex> --description "<what it covers>"
```

When updating an issue that covers another app or package, or has no label, add the missing labels.
