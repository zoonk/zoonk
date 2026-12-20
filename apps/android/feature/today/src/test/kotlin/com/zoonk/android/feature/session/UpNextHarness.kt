package com.zoonk.android.feature.session

import androidx.compose.runtime.Composable
import com.zoonk.android.app.AppSnackbars
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.EventTracker
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.GenerationEvent
import com.zoonk.android.data.GenerationSource
import com.zoonk.android.feature.mock.MockPaperWait
import com.zoonk.android.feature.today.FakeTodayApi
import com.zoonk.android.feature.today.TodayStore
import com.zoonk.android.feature.wait.TryLessons
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.api.models.Generation
import com.zoonk.api.models.LessonReadiness
import com.zoonk.api.models.MockWriting
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.awaitCancellation
import kotlinx.coroutines.flow.flow
import java.util.UUID

/** Up next on a fake server, which answers readiness as [readiness] says. */
internal class UpNextHarness(
    private val readiness: suspend () -> LessonReadiness = { error("The stop is written") },
    private val generations: GenerationSource = writing,
    /** Who's writing the goal's mock paper, as `GET /goals/{goalId}/mock-writing` answers. */
    private val mockWriting: suspend () -> MockWriting? = { null },
    scope: CoroutineScope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate),
) {
    val ana = AuthenticatedSession("ana", "token-a", "local-a")
    val signIn = FakeSession(ana)
    val api = FakeGoalStopApi()
    val cache = AppCache(signIn, scope)
    private val stops = GoalStopStore(api, cache, TodayStore(FakeTodayApi(emptyList()), cache, scope, { "UTC" })) { "UTC" }

    /** Lessons to try while the goal's lesson 1 is written. */
    var lessons: TryLessons? = null
    val viewModel =
        UpNextViewModel(
            stops,
            cache,
            readiness = { _, _ -> readiness() },
            generations = { generations },
            mockPaper = { paper, _ -> MockPaperWait(paper, { generations }) { mockWriting() } },
        )
    val skips = StopSkipViewModel(stops, EventTracker {})
    lateinit var navigator: AppNavigator

    @Composable
    fun Screen(shown: ShownStop) {
        navigator = rememberAppNavigator()
        UpNextScreen(shown, viewModel, skips, navigator, AppSnackbars(), lessonsFor = { _, _ -> lessons })
    }

    companion object {
        val writing =
            object : GenerationSource {
                override fun events(id: String) =
                    flow {
                        emit(GenerationEvent(status = "completed", step = "planLesson"))
                        emit(GenerationEvent(status = "started", step = "writeLesson"))
                        awaitCancellation()
                    }

                override suspend fun status(id: String) = Generation.Status.RUNNING
            }

        fun readiness(
            status: LessonReadiness.Status,
            setAside: Boolean = false,
        ) = LessonReadiness(
            alternative = null,
            generationId = "run-1".takeIf { status == LessonReadiness.Status.GENERATING },
            setAside = setAside,
            status = status,
        )

        fun shown(
            name: String,
            next: GoalNextView = requireNotNull(goalNext(name).toView()),
        ) = ShownStop(TODAY_GOAL, next, next.next!!)

        /** The set while its next lesson is written, with the day's Review free to do meanwhile. */
        fun withReview(next: GoalNextView.Study): GoalNextView.Study = next.copy(review = studyNext("review-next").review)
    }
}
