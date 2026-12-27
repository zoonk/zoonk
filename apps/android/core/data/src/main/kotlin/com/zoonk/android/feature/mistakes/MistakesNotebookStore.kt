package com.zoonk.android.feature.mistakes

import com.zoonk.android.data.ApiClients
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.Audience
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.DataDomain
import com.zoonk.android.data.appendNext
import com.zoonk.android.data.perform
import com.zoonk.android.feature.maps.BaseMaps
import com.zoonk.android.feature.maps.prepareFor
import com.zoonk.api.apis.MistakesApi.StatusListCurrentUserMistakes
import com.zoonk.api.models.MistakeList
import java.util.UUID

enum class NotebookTab(
    val status: StatusListCurrentUserMistakes,
) {
    Open(StatusListCurrentUserMistakes.OPEN),
    Fixed(StatusListCurrentUserMistakes.FIXED),
    Unavailable(StatusListCurrentUserMistakes.UNAVAILABLE),
}

data class NotebookKey(
    val goalId: UUID?,
    val tab: NotebookTab,
)

interface NotebookApi {
    suspend fun openLesson(
        session: AuthenticatedSession,
        mistakeId: UUID,
    ): UUID

    suspend fun page(
        session: AuthenticatedSession,
        key: NotebookKey,
        cursor: String?,
        timeZone: String,
    ): MistakeList
}

class LiveNotebookApi(
    private val api: ApiClients,
    private val maps: BaseMaps,
) : NotebookApi {
    override suspend fun openLesson(
        session: AuthenticatedSession,
        mistakeId: UUID,
    ) = perform { api.clients(session).mistakes.openMistakeLesson(mistakeId) }.id

    override suspend fun page(
        session: AuthenticatedSession,
        key: NotebookKey,
        cursor: String?,
        timeZone: String,
    ) = perform {
        api.clients(session).mistakes.listCurrentUserMistakes(
            goalId = key.goalId,
            limit = PAGE_SIZE,
            status = key.tab.status,
            timeZone = timeZone,
            cursor = cursor,
        )
    }.let { maps.prepareFor(it) }

    private companion object {
        /** Main's page size: as many as the list allows, so a skill's mistakes are rarely split across pages. */
        const val PAGE_SIZE = 50L
    }
}

class MistakesNotebookStore(
    private val api: NotebookApi,
    private val cache: AppCache,
    private val timeZone: () -> String,
) {
    val notebooks =
        cache.keyed<NotebookKey, MistakeList>(Audience.SignedIn, DOMAINS) { session, key ->
            session?.let { api.page(it, key, cursor = null, timeZone()) }
        }

    suspend fun openLesson(mistakeId: UUID) =
        cache.request(invalidating = setOf(DataDomain.LearnerModel)) { session -> api.openLesson(session, mistakeId) }

    /** Appends the next page, as [appendNext] does. */
    suspend fun more(key: NotebookKey): Boolean =
        notebooks[key].appendNext(
            cursor = { it.pagination.nextCursor },
            read = { session, cursor -> session?.let { api.page(it, key, cursor, timeZone()) } },
            append = { shown, next ->
                val seen = shown.`data`.mapTo(HashSet()) { it.id }
                shown.copy(
                    `data` = shown.`data` + next.`data`.filterNot { it.id in seen },
                    pagination = next.pagination,
                    // A rule whose mistakes span two pages is one group.
                    rules =
                        (shown.rules + next.rules).groupBy { it.id }.values.map { same ->
                            same.first().copy(mistakeIds = same.flatMap { it.mistakeIds }.distinct())
                        },
                )
            },
        )

    private companion object {
        val DOMAINS = setOf(DataDomain.LearnerModel, DataDomain.UserProgress)
    }
}
