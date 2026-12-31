package com.zoonk.android.feature.session

import com.zoonk.android.data.MutationResult
import com.zoonk.android.feature.stages.PlanOp
import com.zoonk.android.feature.stages.PlanStore
import com.zoonk.api.models.PathChangeResult

/** Goes on from a finished goal: its next level is a new goal, and a language's the same goal with a higher aim. False when it didn't save. */
suspend fun PlanStore.keepGoing(offer: NextLevel): Boolean =
    when (offer) {
        is NextLevel.Level -> {
            continueAtNextLevel(offer.goalId) is MutationResult.Done
        }

        is NextLevel.Aim -> {
            val result = change(offer.goalId, listOf(PlanOp.Aim(offer.to)))
            (result as? MutationResult.Done)?.value?.status == PathChangeResult.Status.APPLIED
        }

        is NextLevel.Related -> {
            false
        }
    }
