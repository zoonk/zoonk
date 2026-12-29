package com.zoonk.android.feature.stages

import com.zoonk.api.models.Plan

/**
 * What the Plan's answers about its prerequisites (the recommendation, what a pick changes) are worked out from, as
 * main's `getPlanAdviceRevision`. The plan's id is in it, since another goal's plan can look the same and need another
 * answer; refreshes that change none of these keep the answers.
 */
fun planAdviceRevision(plan: Plan): List<Any?> =
    listOf(
        plan.planId,
        plan.examDate,
        plan.steering,
        plan.areas,
        plan.bases,
        plan.examChoices,
    )
