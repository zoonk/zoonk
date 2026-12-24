# Command line

Read your company's courses and results, and ask to give something to a team, from a terminal or a script.

You need Node.js 24 or later. Log in once, through your browser:

```sh
npx zoonk login
```

Then ask:

```sh
npx zoonk team trainings
```

`npx zoonk team help` lists every command, and `--help` after one says what it takes. Answers are JSON, so you can pass them to other programs.

`npx zoonk@latest` always runs the latest version. If you installed `zoonk`, run `zoonk update` or `zoonk upgrade` to get it.

## Ask to give a course

Put it in a file. `npx zoonk team show` gives the ids of your teams, and `npx zoonk team trainings` the ids of your courses:

```json
{
  "reason": "New card machines arrive on Monday",
  "requestKey": "card-machines-2027",
  "give": {
    "what": { "kind": "training", "trainingId": "TRAINING_ID" },
    "to": { "kind": "teams", "groupIds": ["TEAM_ID"] },
    "by": { "kind": "daysIn", "days": 7 }
  }
}
```

Then ask for it:

```sh
npx zoonk team ask request.json
```

You get back the link where a person [approves it](/docs/approving). Until then, nobody has it. The same `requestKey` never asks twice.

## In several companies

Say which one with `--team`, or set `ZOONK_TEAM`. It's the name in the company's address: `acme` for `teams.zoonk.com/c/acme`.

## Log out

```sh
npx zoonk logout
```
