# A PR body with pictures

Read this before you send a PR body that shows screenshots or videos.

Upload only [public evidence](../../../guides/public-github.md) after the [picture read](../../zoonk-commit/references/picture-read.md).

## Upload them

Upload the body's screenshots and videos ([show the change](../../zoonk-commit/references/show-the-change.md)) with `gh` 2.99 or newer, from the repository root: link each local file in the body as `![description](path)`, with no spaces in the path (`tmp/pr-media/media.md` already does), then pass every one with `--attach` (`pnpm pr:capture` prints the flags): `gh pr create --title <title> --body-file <body> --attach <file> --attach <file>`, or `gh pr edit <pr> --body-file <body> --attach <file>` on an open PR. `gh` uploads each to GitHub and puts its URL where the body linked it; a video alone in its paragraph plays inline. When an upload fails, `gh` still creates or updates the PR with the others and exits non-zero, so check that `gh pr view <pr> --json body` has no local path left, and attach what's missing with `gh pr edit`. `gh` takes at most 50 `--attach` files per command: send the first 50, then save the posted body (`gh pr view <pr> --json body --jq .body`) to a file and `gh pr edit --body-file` it with the next 50, until no local path is left.

A harness tool that opens or edits a PR without taking files can't upload pictures, so when one opened the PR, follow it with `gh pr edit --attach`. `gh` needs the network and the user's GitHub login: in a sandbox that blocks either, ask to run the command outside it. For public pictures, resolve upload problems before opening the PR. If a picture must stay private, describe the result instead.

## After a push

A merge or a fix that doesn't change what a pictured screen shows keeps the pictures, their read and the body as they are. When the PR's own change, or a merge from the base, visibly alters a pictured screen, retake that screen, have the retake [read](../../zoonk-commit/references/picture-read.md), and send the body again: an after picture shows what merging ships, so a reviewer never judges a screen the base already changed.
