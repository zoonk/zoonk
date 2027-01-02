# Every door to a plan or a bill

Read this before adding a way for a company's plan or bill to change, and [contracts and their payments](contract-billing.md) for the rules it names.

Each door says what answers it, and in brackets the functions that write. `plan-doors.test.mts` finds every function that writes a plan or a bill and asks for its name here. What it can't see is by hand: a value that turns one door into two, such as a payment with no day, and time passing. Show a new door in a column of `plan-cases.ts` or a row too.

## Its owner

- **Adds a card,** in two tabs, from an old page, or a bank confirms it a day later: every card is saved, and days decide (`saveCompanySubscription`, `openPeriod`, `openCardMonths`). Its first plan fixes the currency (`fixTeamsCurrency`).
- **Cancels or keeps it,** on the last day too: a day has one plan, whole.
- **Changes the card on Stripe's page:** read from the plan when its bill leaves.
- **Closes, opens again, deletes the company:** every closing is kept (`closeCompany`, `openAgain`, `openClosed`, `addClosing`). A deleted company has no day (`deleteCompany`).
- **Changes the AI limit, or turns calls or chats off:** from the next hold on, never on a closed bill.
- **Changes the country:** only before its first plan. A card keeps its own currency.

## Who's there

- **An owner deletes their account, is banned for good, steps down, leaves, is taken out, or their last day comes:** the last one whose account works and who has no last day ahead can't stop. When none is left, who has run it the longest since they got the role owns it, first of those who stay, or else an owner it asked for who only waits for a place, or it closes: once the account is gone, within the hour, or before anybody changes who's there (`settle`, `keepOwned`). Whoever can't act anymore by then is passed over for the next one. Whoever gets it can act in the same write and has no last day anymore, or nothing changes (`becomeOwner`).
- **A day passes that our job hasn't acted on:** it counts from that midnight on the company's own calendar, for who may act, own, be next and be paid for (`still-here.ts`).
- **Somebody with the company's work email asks to join one nobody runs:** the company is settled first, and so it is for a link and an invitation (`isClosedOnceSettled`), so a colleague only ever gets a closed one, with nothing of the old plan left. Then it's theirs at once, open, with a place of their own (`joinByDomain`). Of two at once, one owns it and the other waits for a yes.
- **Somebody comes, leaves, comes back, is taken out, an import is undone:** a person's days on the open month (`openStay`, `openStays`, `openWaitingStays`, `bringBack`, `endStay`, `endStays`). Whoever an undone import added and never signed in wasn't there that month, also while the month before waits for its bill (`removePeople`). Once it's over nothing they do changes it, before or after its bill is made (`every-ending.test.ts`).
- **Somebody let in by a link uses the invitation the company sent them too:** their two entries become one. A day both had is one person's from the month that's going on, and a month that's over stays as it was (`joinDays`).

## Our team

- **Agrees on a contract, for a request too:** a day has one plan (`giveContract`, `claimRequest`). Refused while the company is closed, and the only one that is.
- **Ends it or takes it back:** on a day still open, or before its first (`endContract`). A closing ends it that day (`endContractsOnClosing`). Declining a request changes no plan (`declineContract`), and neither do its file, its names or its invoice (`changeContractFacts`, `attachContractInvoice`).
- **Writes nothing as a contract's agreed end passes:** it goes on until our team ends it or another takes its place. By person, each month goes on being asked for. A price for everybody asks for no other installment, and a trial stays free.
- **Marks a payment as received, or undoes that:** one with no day takes it back, and exactly what was owed is owed again (`recordContractPayment`). It opens and closes nothing, so it works once the company closed, which is when its last bill is paid. Only what's asked for can have come (`writeUsedPayment`), and a second tap changes nothing.
- **Lifts the AI ceiling, or opens a company:** no plan and no bill change (`endAiCeiling`).

## Stripe

- **In its dashboard, our team cancels, voids, marks as paid, refunds:** days decide, what's owed clears within the hour, one written off is still owed, and a refund changes no plan (`noteInvoice`, `checkUnpaid`).
- **In its dashboard, our team deletes the customer:** the day stays theirs, a new card makes another customer, and what's owed shows as unpaid.
- **Our team pauses and resumes a card there,** also twice: every pause is kept, also one we heard late or never, while our job runs once in the 30 days Stripe keeps it (`hearPauses`, `addStripePauses`). Resumed with a new billing date, another month begins at once and the one before stops there (`plan-days.ts`). Resumed with the same date, the month goes on, less the days nobody could get in.
- **It says `past_due`, `unpaid`, `paused`:** the plan closes a week later, at once, at once, and opens as it's paid (`pauseCard`, `resumeCard`).
- **It says `incomplete`, `incomplete_expired`, or cancels one of those:** it never worked, so it has no day.
- **It refuses the card on a bill of a plan that ended:** `brand_unpaid_invoices`, from the invoice's own day, read by our job too, on the owner's page and in Admin.
- **Any event late, twice or out of order, and our job down or beside it:** everything is read fresh, and asking Stripe for what's done already is done (`handleCompanyEvent`, `syncCompanySubscription`, `reconcileCompanyBill`).

## A month

- **AI is used, or still runs as a month closes:** held before it starts, then on the plan's month, or its next one, or ours (`placeHolds`, `endHold`, `settleHold`, `settleHoldInWrite`, `releaseStaleHolds`, `giveBackUnused`, `chargeHold`, `changeHold`, `spendHold`, `settleFinishedLesson`).
- **Somebody finishes a lesson of a company's page:** nothing was held, so it's billed only while the plan is live and the month has room, once (`billPageFinish`).
- **Something is made, or fails:** a company of Teams pays for what it got, once, in the month it's there ([paid once made](contract-billing.md#paid-once-made)) (`payOnceMade`, `openGoalHold`, `endOutlineHold`).
- **It's over:** closed once, with its people, and asked for once (`closePeriod`, `chargePeople`, `billPeriod`, `billContractPeriods`, `openContractMonths`).
- **Our price or an exchange rate changes, or there's no rate:** a checkout and a contract keep their price, a month its rate, and none opens without one.
- **Brands gives its page away or loses it:** its plan moves and ends (`moveBill`, `endLostPlan`).
- **Brands' page loses its last owner:** the admin who joined first owns it, or its plan ends with the month that's paid (`endWithPage`), and never a plan of Teams.

## A school's plan

A school has a card or a contract, and no days of people or bills of ours: Stripe counts a card's month, and a contract's payments are asked for as anybody's. What each plan opens, and what happens after it, is in [core's guide for schools](../../packages/core/src/schools/AGENTS.md#a-schools-plan).

- **Somebody asks to talk,** twice or from no school yet: one request waits, with what they said last, and no plan changes (`askForContract`).
- **A school opens:** it has one trial, once, on what's left of its opener's first (`writeTrial`). A later school of the same person adds no days and no money.
- **Our team makes a trial longer:** it runs until that day, also once it was over, and spends an amount of its own from then on (`lengthenTrial`).
- **It subscribes by card while on a trial:** the trial ends the day before, so a day has one plan (`endTrials`).
- **Our team says how much AI may write for it:** no day and no payment change (`writeContentUsd`).
- **The school is deleted:** what was paid stays, without anybody's name, phone or file (`forgetSigner`).
- **Sample data and tests:** what our team would have given in Admin (`seedContract`, `seedRequest`). Nothing a customer does calls them.
