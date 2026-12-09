package com.zoonk.android.feature.checkpoint

import com.zoonk.api.models.CheckpointPhase

/** Main's `getResultRows` for a win, the only result with rows beside it. Its Brain Power is the score's readout, as at every task's end, never a row. */
internal data class ResultRows(
    val badge: Boolean,
    val nextPhase: CheckpointPhase?,
    val phaseComplete: Boolean,
) {
    val isEmpty: Boolean get() = !badge && !phaseComplete && nextPhase == null
}

internal fun resultRows(duel: Duel): ResultRows {
    val checkpoint = duel.read.checkpoint
    val reward = checkpoint.reward

    return ResultRows(
        badge = reward.badge,
        nextPhase = checkpoint.nextPhase?.takeIf { reward.phaseComplete && duel.read.isDuel },
        phaseComplete = reward.phaseComplete,
    )
}

/** A result reopened later has no completion: a win shows its prize, a loss nothing. */
internal fun earnedBrainPower(
    duel: Duel,
    won: Boolean,
): Long = duel.state.completion?.brainPower ?: if (won) duel.read.checkpoint.reward.brainPower else 0
