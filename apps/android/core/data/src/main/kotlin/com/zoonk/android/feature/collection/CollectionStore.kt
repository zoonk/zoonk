package com.zoonk.android.feature.collection

import com.zoonk.android.data.ApiClients
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.Audience
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.DataDomain
import com.zoonk.android.data.Resource
import com.zoonk.android.data.SessionSource
import com.zoonk.android.data.perform
import com.zoonk.android.data.value
import com.zoonk.api.models.Buddy
import com.zoonk.api.models.MilestoneList
import com.zoonk.api.models.MilestoneWinsPage

interface CollectionApi {
    suspend fun collection(session: AuthenticatedSession): MilestoneList

    /** The wins after [cursor], newest first; the newest page without one. */
    suspend fun wins(
        session: AuthenticatedSession,
        cursor: String?,
    ): MilestoneWinsPage
}

class LiveCollectionApi(
    private val api: ApiClients,
) : CollectionApi {
    override suspend fun collection(session: AuthenticatedSession) = perform { api.clients(session).milestones.listCurrentUserMilestones() }

    override suspend fun wins(
        session: AuthenticatedSession,
        cursor: String?,
    ) = perform { api.clients(session).milestones.listCurrentUserMilestoneWins(cursor) }
}

/** The buddy's collection: every pair the learner owns or can earn, the one to go for next, and the Challenge wins with every win. */
class CollectionStore(
    private val api: CollectionApi,
    cache: AppCache,
    private val sessions: SessionSource,
    private val setGlasses: suspend (Buddy.Glasses) -> Boolean,
) {
    val collection: Resource<MilestoneList> =
        cache.resource(Audience.SignedIn, COLLECTION) { session -> session?.let { api.collection(it) } }

    /** The wins read so far, newest first: the newest page, then each earlier one the learner asked for. */
    val wins: Resource<MilestoneWinsPage> =
        cache.resource(Audience.SignedIn, WINS) { session -> session?.let { api.wins(it, cursor = null) } }

    private var wearing = 0

    /**
     * The buddy wears [glasses] at once; a save that fails reads the collection again, unless a later
     * pick is still on its way. False when it didn't save.
     */
    suspend fun wear(glasses: Buddy.Glasses): Boolean {
        val worn = MilestoneList.Worn.entries.firstOrNull { it.value == glasses.value } ?: return false
        collection.state.value.value
            ?.let { collection.replace(it.copy(worn = worn)) }
        wearing++
        val saved =
            try {
                setGlasses(glasses)
            } finally {
                wearing--
            }
        if (!saved && wearing == 0) collection.refresh()
        return saved
    }

    /** Reads the wins before the listed ones into the list; false when they couldn't be read. */
    suspend fun showEarlierWins(): Boolean {
        val cursor =
            wins.state.value.value
                ?.nextCursor ?: return true
        val session = sessions.current ?: return true
        val revision = wins.revision
        val page =
            try {
                api.wins(session, cursor)
            } catch (e: ApiException) {
                if (e.error == ApiError.Unauthorized) sessions.expire(session)
                return false
            }
        if (sessions.current == session && wins.revision == revision) {
            wins.update { MilestoneWinsPage(nextCursor = page.nextCursor, wins = it.wins + page.wins) }
        }
        return true
    }

    private companion object {
        /** What earns a pair (a lesson, a question, a call, a saved map), what's offered (goals, plan) and what's worn. */
        val COLLECTION =
            setOf(
                DataDomain.BuddyConversations,
                DataDomain.Goals,
                DataDomain.LearningProfile,
                DataDomain.SavedMindMaps,
                DataDomain.UserProgress,
                DataDomain.UserSession,
                DataDomain.UserSubscription,
            )

        val WINS = setOf(DataDomain.UserProgress, DataDomain.UserSession)
    }
}
