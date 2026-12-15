# Subscribing and limits

How a paid feature, the subscription gate and a usage cap look and read, on the web, iOS and Android alike.

## A paid feature

- **It looks like any other.** A free learner or a guest sees every feature a subscriber sees, in the same place and the same look: content that needs Plus is never hidden, and nothing marks it as paid (no badge, chip or lock on its row, card, path entry or button, no card that announces it). It opens where it always does.
- **One gate, at the moment of use.** `SubscribeGate` (`@zoonk/learn/_components/subscribe-gate`) shows once, in the feature's place, when the learner tries to use it (starts the mock, opens a new lesson once the free ones are used, creates a goal past the limit). Never a dialog, a toast, a repeated prompt or a notice on the page before the gate.
  - A page whose whole job is gated shows only the gate under its header (the new-goal page at the goal limit has no field and no examples).
  - Where the learner asked for a whole screen (a lesson, a call, a mock, a challenge) the gate is that screen: its words in the body (`GateWords`) and "Subscribe" as the bar's one main action (`SubscribeMainAction`); ✕ leaves.
  - Where the try happens inside a screen or a sheet that stays (a message to the buddy, an explanation, a call's length, a task's "Start") the gate takes the place of the answer or the button.
  - A row on a page leads where it always leads; the gate is at the destination.
- **"Subscribe."** Every action that leads to paying reads "Subscribe". The plan's name ("Plus") appears only where plans are compared (pricing, the subscription page) and in the account menu of someone who has it.

## A cap

A cap is not a locked feature, and it never surprises.

- **From three left**, a limit is drawn where the thing it limits is started, as one row (`LimitRow`, `@zoonk/learn/_components/limit-row`), its allowance as cells (`AllowanceCells`, one ink cell per use left, never progress blue). Today shows it as a row that opens its sheet; in a session a lesson cap shows on Up next, in the next stop's place, before the tap.
- **At the cap** the same row says when more comes back and the one thing to do (a guest creates a free account, a free learner subscribes, a subscriber waits), in the place of what the cap stops: the buddy's composer shows it instead of a field that looks usable, and an upload's controls give way to it. Every limit notice draws the row (`LimitNoticeBody`), so a new limit adds its words, never its own layout.
- **One window.** Every monthly cap on every plan (lessons, messages, explanations, mind maps, previews, new goals, uploads, questions about material, call time, mock exams) counts the last 30 days: each use comes back 30 days after it was made, and nothing resets on the 1st, so a learner can reason about it. The words say "a month" ("20 lessons a month"), never "30 days", "next month" or "this month". Daily caps count by the day. A free lesson counts when the learner starts it; a map the learner asks for counts the new lessons it writes, as its screen says.
- **One shape for every cap** (`LessonLimitNotice`, `HelpLimitNotice`, `MindMapLimitNotice`, `OutlineLimitNotice`, `CallLimitNotice`, onboarding's goal gate and its one-line errors): what ran out as the title, in the learner's words ("You've used your free lessons"; a day's cap keeps "No more messages today"), and when more comes back as the one line ("More on November 22, or subscribe to keep going."; "later today" or "tomorrow" when it is; Plus drops the subscribe clause; "More tomorrow" for a day's cap). One hook writes that line (`useComesBackLine`) and one the title (`useCapWords`); where a gate is one line (a toast, an error), they're one sentence (`useLimitText`).
- **A refusal lasts until its instant**, and then the server decides again (`useLiveLimit`). Once the day comes, the title and the offer go: where the action stayed on screen, the notice is "You can try again now."; where it didn't, the action comes back in the box the offer was in ("Your next free lesson is ready" over "Start"). The held space keeps its height (`useHeldSlot`), so nothing moves under the learner's finger. A refusal already past on arrival is read as the device's clock running ahead: it keeps its gate, with no date.
- The day is said by its day and month, never a year, and a page drawn on the server keeps a dated line invisible until the browser names the day in the learner's own zone.
- A page that offers one action on many rows (Mind maps' "Create" and "Create all") keeps no stop on the device: the offer in its list, from the server, is the gate. A refusal every row would get shows its notice and hides the action on every row while the page reads the list again; one only a row gets stays on that row.
- The lesson's own cap screen shows the title over the allowance's cells with when more comes back, the sleeping buddy as its object, and what stays free as the bar's other action ("Practice mistakes") before "Subscribe". A request for several new lessons at once (a chapter's mind map) says the day the whole of it fits, or that it needs a subscription when it needs more than the free plan has; it never says the learner used their free lessons when they haven't.
- No pricing page or limit message shows how many minutes of calls come with a subscription or without one.
