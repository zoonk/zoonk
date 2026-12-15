#!/bin/sh
# Git's pre-push hook, set up by `pnpm worktree:setup`: refuses a push that updates several branches.
# When one push updates a pull request's branch and its base, GitHub starts every check twice and
# cancels one copy, which can block the merge until it's rerun. Each input line is
# `<local ref> <local commit> <remote ref> <remote commit>`; all zeros means a deleted or new branch.
branches=$(awk '$3 ~ /^refs\/heads\// && $2 !~ /^0+$/ && $4 !~ /^0+$/ { sub(/^refs\/heads\//, "", $3); print "  " $3 }')

if [ "$(printf '%s' "$branches" | grep -c .)" -gt 1 ]; then
  printf 'This push updates several branches:\n%s\nPush each on its own, the bottom of a pull request stack first (`git push origin <bottom> && git push origin <next>`). Pushed together, they make GitHub start every check twice and cancel one copy, which can block the merge.\n' "$branches" >&2
  exit 1
fi
