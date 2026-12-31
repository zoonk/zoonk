package com.zoonk.android.feature.stages

import com.zoonk.api.models.PathBase
import com.zoonk.api.models.Plan

/** Main's `useBasesAdviceStore`: what the prerequisites sheet's opening asked, for the plan revision it was asked of. */
data class BasesAdviceAsk(
    val revision: List<Any?>,
    val status: Status,
    val recommended: PathBase.Choice? = null,
) {
    enum class Status { Pending, Answered, Unanswered }
}

/** The choice to mark Recommended on [plan]: none for any other plan or day than the one it was asked of. */
fun BasesAdviceAsk?.recommendedFor(plan: Plan): PathBase.Choice? = this?.takeIf { it.revision == planAdviceRevision(plan) }?.recommended
