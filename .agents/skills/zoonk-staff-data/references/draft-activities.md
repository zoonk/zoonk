# Draft activities for many lessons

`pnpm zoonk staff lesson-activities --ids-file lessons.txt --out <dir>` drafts what older published lessons lack: the activity each practice screen's skill calls for, or a language lesson's dialogue and pattern table. The file lists up to 1,000 lesson ids in the order you want them proposed (ids can also follow the command). Keep `<dir>` outside the repository.

- It starts one job and follows it, about 2 minutes per 100 language lessons. Run it in the background and wait for it to exit. It prints the job id first; `--resume <jobId> --out <dir>` follows the job again and rewrites its files.
- When the job ends it writes `proposal-N.json` files of at most 250 fixes, and prints each skipped or failed lesson with why. Check and propose each file with the [usual content-fix commands](propose-a-fix.md). The check refuses the whole file when one fix fails and names it (`fixes[19]: …`): take that fix out, check again, and report the lesson if its problem is in the lesson.
- A language lesson gets the published-screen quality check even if neither activity fits. An entry in the job's `skipped` list includes `findings` when the check ran. Review those findings and propose any verified corrections separately.
- Running the same command again while its job runs joins it, and restarts a part that stopped. Once the job ended, the same command starts a new one: a lesson drafted before and unchanged since replays its draft without model calls, so only failed and changed lessons are drafted again. Each start counts its lessons toward the day's limit.
- One job runs at a time across staff, and the platform drafts at most 1,000 lessons per 24 hours. A start past either is refused, with when it can run.
