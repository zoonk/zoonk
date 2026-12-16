package com.zoonk.android.feature.goalcontent

import com.zoonk.android.data.ApiClients
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.Audience
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.DataDomain
import com.zoonk.android.data.KeyedResources
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.perform
import com.zoonk.android.data.value
import com.zoonk.android.feature.plan.PlanStore
import com.zoonk.android.navigation.AppRoute
import com.zoonk.api.models.AreaPractice
import com.zoonk.api.models.AreaPracticeInput
import com.zoonk.api.models.ChangeChapterLessons
import com.zoonk.api.models.PathChapterLesson
import com.zoonk.api.models.PathGoalChapter
import com.zoonk.api.models.StudyBlock
import kotlinx.datetime.TimeZone
import java.util.UUID

data class ChapterKey(
    val goalId: UUID,
    val chapterId: UUID,
)

interface GoalContentApi {
    suspend fun changeLessons(
        session: AuthenticatedSession,
        key: ChapterKey,
        quote: String,
    )

    suspend fun chapter(
        session: AuthenticatedSession,
        key: ChapterKey,
    ): PathGoalChapter

    suspend fun practiceArea(
        session: AuthenticatedSession,
        goalId: UUID,
        input: AreaPracticeInput,
    ): AreaPractice
}

class LiveGoalContentApi(
    private val api: ApiClients,
) : GoalContentApi {
    override suspend fun changeLessons(
        session: AuthenticatedSession,
        key: ChapterKey,
        quote: String,
    ) {
        perform {
            api
                .clients(
                    session,
                ).plans
                .changeChapterLessons(key.goalId, ChangeChapterLessons(chapterId = key.chapterId, quote = quote))
        }
    }

    override suspend fun chapter(
        session: AuthenticatedSession,
        key: ChapterKey,
    ) = perform { api.clients(session).learner.getGoalChapter(key.goalId, key.chapterId) }

    override suspend fun practiceArea(
        session: AuthenticatedSession,
        goalId: UUID,
        input: AreaPracticeInput,
    ) = perform { api.clients(session).studySessions.createAreaPractice(goalId, input) }
}

sealed interface PracticeOutcome {
    data class Opened(
        val route: AppRoute,
    ) : PracticeOutcome

    data object NothingToPractice : PracticeOutcome

    data object Failed : PracticeOutcome
}

/** A goal's chapter pages, and practice on a chapter; the subject page changes the plan through the Plan's store. */
class GoalContentStore(
    private val api: GoalContentApi,
    private val cache: AppCache,
    private val timeZone: () -> TimeZone = TimeZone::currentSystemDefault,
) {
    // Subscribing opens the lessons a free exam plan held for Plus.
    val chapter: KeyedResources<ChapterKey, PathGoalChapter> =
        cache.keyed(Audience.SignedIn, PlanStore.PLAN_DOMAINS) { session, key -> session?.let { api.chapter(it, key) } }

    /** A write's invalidation can cancel the read before it lands, so it's read again then, a few times at most. */
    suspend fun lessons(key: ChapterKey): List<PathChapterLesson>? {
        val read = chapter[key]
        repeat(READ_ATTEMPTS) {
            read.load()
            when (val state = read.state.value) {
                is LoadState.Loaded -> {
                    return state.value.lessons
                }

                LoadState.Idle, LoadState.Loading -> {}

                LoadState.Empty, is LoadState.Failed -> {
                    return null
                }
            }
        }
        return null
    }

    suspend fun changeLessons(
        key: ChapterKey,
        quote: String,
    ): MutationResult<Unit> =
        cache.save {
            val domains = PlanStore.WRITE_DOMAINS
            val result =
                cache.mutate(invalidating = domains, explained = { it.code == "PLAN_CHANGE_CONFLICT" }) {
                    api.changeLessons(it, key, quote)
                }
            if (result is MutationResult.Failed) cache.invalidate(domains)
            result
        }

    /** Extra practice on a chapter, opened where its block plays; null when the session changed meanwhile. */
    suspend fun practice(key: ChapterKey): PracticeOutcome? =
        when (
            val result =
                cache.request(invalidating = setOf(DataDomain.UserProgress), explained = { it.code == NOTHING_TO_PRACTICE }) { session ->
                    api.practiceArea(session, key.goalId, AreaPracticeInput(areaId = key.chapterId.toString(), timeZone = timeZone().id))
                }
        ) {
            is MutationResult.Done -> {
                PracticeOutcome.Opened(result.value.route)
            }

            is MutationResult.Failed -> {
                when (result.code) {
                    NOTHING_TO_PRACTICE -> PracticeOutcome.NothingToPractice
                    else -> PracticeOutcome.Failed
                }
            }

            MutationResult.Obsolete -> {
                null
            }
        }

    private companion object {
        const val NOTHING_TO_PRACTICE = "NOTHING_TO_PRACTICE"
        const val READ_ATTEMPTS = 3
    }
}

/** A lesson block opens its lesson, which waits while it's written; any other block plays in the session. */
private val AreaPractice.route: AppRoute
    get() {
        val lessonId = block.lessonId
        return when {
            block.kind != StudyBlock.Kind.LEARN -> AppRoute.QuestionBlock(sessionId = sessionId.toString(), blockId = block.id.toString())
            lessonId != null -> AppRoute.Lesson(lessonId = lessonId.toString(), sessionId = sessionId.toString())
            else -> AppRoute.Today
        }
    }
