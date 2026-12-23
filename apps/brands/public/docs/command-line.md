# Command line

Read your company's Zoonk page and suggest changes from a terminal or a script.

You need Node.js 24 or later. Log in once, through your browser:

```sh
npx zoonk login
```

Then ask:

```sh
npx zoonk brand problems --days 7
```

`npx zoonk help` lists every command, and `--help` after one says what it takes. Answers are JSON, so you can pass them to other programs.

`npx zoonk@latest` always runs the latest version. If you installed it with `npm install -g zoonk`, `zoonk update` (or `zoonk upgrade`) brings it up to date, and `zoonk --version` says which one you have.

## Suggest a change

Put it in a file:

```json
{
  "reason": "New return policy",
  "requestKey": "return-policy-2026",
  "fixes": [
    {
      "changes": [
        { "model": "Course", "id": "COURSE_ID", "set": { "title": "Returns and repairs" } }
      ]
    }
  ]
}
```

Check it, then suggest it:

```sh
npx zoonk brand changes check change.json
npx zoonk brand changes propose change.json
```

You get back the link where an admin [approves it](/docs/approving). `npx zoonk brand courses` gives the ids, and `npx zoonk brand changes options` says what can change. The same `requestKey` never suggests twice.

## In several companies

Say which one with `--brand`, or set `ZOONK_BRAND`. It's the name in the page's address: `acme` for `acme.zoonk.app`.

## Log out

```sh
npx zoonk logout
```
