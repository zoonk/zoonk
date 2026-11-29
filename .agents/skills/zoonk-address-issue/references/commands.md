# Issue commands

The `gh` commands [addressing an issue](../SKILL.md) uses, in its order. Use your harness's issue tools instead when they do the same job.

## Read an issue

Its comments, then its state, author, type, priority, board status and links:

```sh
gh issue view <n> --repo zoonk/zoonk --comments

gh api graphql -F n=<n> -f query='
query($n: Int!) {
  repository(owner: "zoonk", name: "zoonk") {
    issue(number: $n) {
      state stateReason authorAssociation author { login }
      issueType { name }
      issueFieldValues(first: 10) { nodes { ... on IssueFieldSingleSelectValue { name field { ... on IssueFieldSingleSelect { name } } } } }
      projectItems(first: 5) { nodes { project { number } status: fieldValueByName(name: "Status") { ... on ProjectV2ItemFieldSingleSelectValue { name } } } }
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

Issues, open and closed, with each one's status on the project board:

```sh
gh issue list --repo zoonk/zoonk --state all --search "<words>" --json number,title,state,projectItems \
  --jq '.[] | "#\(.number) \(.state) \([.projectItems[].status.name] | join(",")): \(.title)"'

gh pr list --repo zoonk/zoonk --state open --search "<words>"
```

## Set the board status

The [Zoonk Development](https://github.com/orgs/zoonk/projects/37) project. Adding an issue that's already there changes nothing:

```sh
gh project item-add 37 --owner zoonk --url https://github.com/zoonk/zoonk/issues/<n>
gh project item-edit 37 --owner zoonk --url https://github.com/zoonk/zoonk/issues/<n> --field Status --value "In Progress"
```

These need `gh` 2.97 or newer, which sets a field by name, and the `project` scope on its token. If `gh` says the scope is missing, ask the user to run `gh auth refresh -s project`, carry on, and set the status once they have.

## Close one

```sh
gh issue close <n> --repo zoonk/zoonk --reason "not planned"
```
