package com.zoonk.android.feature.checkpoint


/** A result reopened later has no completion: a win shows its prize, a loss nothing. */
internal fun earnedBrainPower(
    duel: Duel,
    won: Boolean,
): Long = duel.state.completion?.brainPower ?: if (won) duel.read.checkpoint.reward.brainPower else 0
