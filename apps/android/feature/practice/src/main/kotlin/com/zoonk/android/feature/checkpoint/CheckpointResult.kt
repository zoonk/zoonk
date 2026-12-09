package com.zoonk.android.feature.checkpoint

import com.zoonk.android.feature.session.ownBrainPower

/** A result reopened later has no completion: a win shows its prize, a loss nothing. */
internal fun earnedBrainPower(
    duel: Duel,
    won: Boolean,
): Long = duel.state.completion?.ownBrainPower ?: if (won) duel.read.checkpoint.reward.brainPower else 0
