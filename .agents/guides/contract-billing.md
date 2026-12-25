# Contracts and their payments

Read this before changing when a contract starts or ends, what a company is asked to pay for it, or how it follows a card. Who pays for a learner's AI is in [who pays](company-billing.md).

- **When a contract runs is one answer,** `listContractRuns` (`companies/money/contract-runs.ts`): from its first day until our team ends it or the next one starts, past the last day that was agreed. Access, the page and the charge all ask it, so never read a plan's row for any of them.
- **A day is the company's own,** and it's on one bill alone (`getChargedDays`). A contract has its first day whole, whatever the card before it did that day, and none starts on a day that's already on a closed bill.
- **A contract ends a card.** Our team agrees on one first day and presses once. `followContract` then brings Stripe to it on every event and every hour, and gives the card back when the contract never starts.
- **A payment that was received never changes.** What a month adds goes on the next one nobody made, or on one of its own (`contracts/contract-payments.ts`), and `extra` keeps how much that is: a contract cut short stops asking for what was agreed for later, never for what its months already added.
- **A new way for a plan to change is a row** in `contract-changes.test.ts` or `card-changes.test.ts`, with its days and its amounts worked out by hand.
