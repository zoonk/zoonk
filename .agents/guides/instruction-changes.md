# Testing an instruction change

A rule that reads well isn't evidence: run agents on the old and new text and compare what they make and what it cost them.

1. Start the baseline agents before any edit, and leave the files they read alone until they finish, since children that share the lead's checkout read its files.
2. Give every round the same brief with no hint of the hypothesis, read-only on the repository and writing only to a run folder outside it. Repeat a task to see the variance, and treat a difference smaller than it as no result.
3. Include tasks beyond the case that prompted the change, so the rule isn't fitted to it. To test removing a rule, include the failure it was written for: tasks that pass either way can't show the removal is safe.
4. Change one rule per comparison, so a gain or a loss points at its cause.
5. Have blind judges compare pairs in random order, with the key kept from them, against the user's own words. Give fresh readers of each version the same pictures, including ones that should pass.
6. Count the cost beside the quality: agents started, turns and tokens per finished task. A rule that adds checks, hand-offs or turns without better work is a loss.
