# Issue commands

The `gh` commands [addressing an issue](../SKILL.md) uses, in its order. Use your harness's issue tools instead when they do the same job.

## Read an issue

Its title, body and comments, then its state, author, type, priority, status and links. Without a terminal, `gh issue view --comments` prints only the comments, so ask for the fields:

```sh
gh issue view <n> --repo zoonk/zoonk --json title,body,comments

gh api graphql -F n=<n> -f query='
query($n: Int!) {
  repository(owner: "zoonk", name: "zoonk") {
    issue(number: $n) {
      state stateReason status { name } authorAssociation author { login }
      issueType { name }
      issueFieldValues(first: 10) { nodes { ... on IssueFieldSingleSelectValue { name field { ... on IssueFieldSingleSelect { name } } } } }
      parent { number title state }
      subIssues(first: 50) { nodes { number title state } }
      blockedBy(first: 50) { nodes { number title state } }
      blocking(first: 50) { nodes { number title state } }
      duplicateOf { number }
      closedByPullRequestsReferences(first: 10) { nodes { number state url } }
      timelineItems(itemTypes: [CROSS_REFERENCED_EVENT, MARKED_AS_DUPLICATE_EVENT], first: 50) {
        nodes {
          ... on CrossReferencedEvent { source { ... on Issue { number state title } ... on PullRequest { number state url } } }
          ... on MarkedAsDuplicateEvent { duplicate { ... on Issue { number state } } }
        }
      }
    }
  }
}'
```

## Search issues and PRs

Issues, open and closed, with each one's status:

```sh
gh api -X GET search/issues -f q='repo:zoonk/zoonk is:issue <words>' \
  --jq '.items[] | "#\(.number) \(.state) \(.status.name // ""): \(.title)"'

gh pr list --repo zoonk/zoonk --state open --search "<words>"
```

## Set the status

GitHub's own issue status, with `<status>` as `In progress`: the command is in [status](../../zoonk-github-issues/references/metadata.md#status).

## Close one

```sh
gh issue close <n> --repo zoonk/zoonk --reason "not planned"
```
