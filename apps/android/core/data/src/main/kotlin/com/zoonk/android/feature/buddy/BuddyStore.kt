package com.zoonk.android.feature.buddy

import com.zoonk.android.data.ApiClients
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.Audience
import com.zoonk.android.data.DataDomain
import com.zoonk.android.data.Resource
import com.zoonk.android.data.invalidateAtNextChange
import com.zoonk.android.data.perform
import com.zoonk.api.models.BuddyStatus
import com.zoonk.api.models.LearnerSummary
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.flowOf

/** The buddy tab's read: the buddy, its Energy, belt and growth, glasses, today's missions and first steps. */
class BuddyStore(
    private val api: ApiClients,
    cache: AppCache,
    private val timeZone: () -> String,
    summary: Resource<LearnerSummary>,
    scope: CoroutineScope,
    isForeground: Flow<Boolean> = flowOf(true),
) {
    val status: Resource<BuddyStatus> =
        cache.resource(Audience.SignedIn, DOMAINS) { session ->
            session?.let { perform { api.clients(it).milestones.getCurrentUserBuddy(timeZone()) } }
        }

    init {
        // Today's missions and first steps belong to the learner's day, which ends without a write.
        scope.invalidateAtNextChange(summary, status, isForeground)
    }

    private companion object {
        val DOMAINS = setOf(DataDomain.Goals, DataDomain.LearningProfile, DataDomain.UserProgress, DataDomain.UserSession)
    }
}
