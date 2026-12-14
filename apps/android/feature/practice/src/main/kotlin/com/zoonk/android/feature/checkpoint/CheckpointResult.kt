package com.zoonk.android.feature.checkpoint

/** Older results only recorded the prize. A recorded zero is definitive. */
internal fun earnedBrainPower(
    duel: Duel,
    won: Boolean,
): Long =
    duel.state.completion?.brainPower ?: duel.read.checkpoint.result
        ?.brainPower ?: if (won) duel.read.checkpoint.reward.brainPower else 0
