# Who pays for a company's learners

Read this before starting AI work, a lesson or a plan that a company's learner can reach, or changing a company's bill.

- **Decided once, when work is admitted.** `entitlements/_utils/find-sponsor.ts` says whether a company pays: its own lesson (or the private first stop) in its own goal, for an account that accepted its notice, while its plan is live. Never work out a payer later from a goal, a lesson or a call.
- **A hold carries the payer.** An admission that a company pays places a `BrandHold` in its own transaction (`brands/billing/holds.ts`), before the work. A claim takes `subject` (the goal and lesson it's for) and answers with a `holdId`; work a company starts or causes uses `holdCompanyWork`, and a run on what someone asked a company uses `holdRequestWork`.
- **Every call has to carry it.** Pass `holdId` in a workflow's `analytics`; wrap an interactive call in `runUnderHold`, as `runMetered` does. A call without one is Zoonk's cost, silently, so a new path needs a test that its calls carry the hold. End a run's hold with `settleHoldStep`.
- **A full limit refuses a company's next start.** On `full`, the work waits where it's already owed (a follow-up's row, an open flag, a course behind its release) and starts when there's room: a raised limit, the next month or the daily sweep. What an admin approved to be written again (`holdApprovedRewrite`) also waits once the plan ended, so nobody else pays for it. A lesson a learner reaches goes on their own plan instead, and one they opened is never cut. Only work that also runs before a company pays, and can't repeat without end, uses `holdBoundedCompanyWork`, which leaves it to Zoonk.
- **What isn't billed:** failed calls, a call whose cost is unknown, guests, repeats, reviews and second takes, work that outlived the company's last bill, and whatever goes over its limit.
- **A company's money changes only under `lockBill`,** taken after any learner lock and before no other.
- **Stripe is read, never believed from an event.** `syncCompanySubscription` brings everything up to date from Stripe's present state, so events, the hourly run and a repeat all end in the same place. A subscription counts as a company's only on the customer we made for it: metadata is a claim.
- Amounts reach a screen as finished cents, never as a rate.
