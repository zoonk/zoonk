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
import com.zoonk.android.feature.warmup.WarmUpStore
import com.zoonk.android.feature.warmup.beekeepingDeck
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.api.models.Generation
import com.zoonk.api.models.LessonReadiness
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
    scope: CoroutineScope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate),
) {
    val ana = AuthenticatedSession("ana", "token-a", "local-a")
    val signIn = FakeSession(ana)
    val api = FakeGoalStopApi()
    private val cache = AppCache(signIn, scope)
    private val stops = GoalStopStore(api, cache, TodayStore(FakeTodayApi(emptyList()), cache, scope, { "UTC" })) { "UTC" }
    val warmUps = WarmUpStore({ _, _ -> beekeepingDeck() }, cache, signIn)
    val viewModel =
        UpNextViewModel(
            stops,
            cache,
            readiness = { _, _ -> readiness() },
            generations = { generations },
            mockPaper = { paper, _ -> MockPaperWait(paper, { generations }) { null } },
        )
    val skips = StopSkipViewModel(stops, EventTracker {})
    lateinit var navigator: AppNavigator

    @Composable
    fun Screen(shown: ShownStop) {
        navigator = rememberAppNavigator()
        UpNextScreen(shown, viewModel, skips, navigator, AppSnackbars(), warmUps)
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
            warmUpId: UUID? = null,
        ) = LessonReadiness(
            alternative = null,
            generationId = "run-1".takeIf { status == LessonReadiness.Status.GENERATING },
            kind = LessonReadiness.Kind.LESSON,
            setAside = setAside,
            status = status,
            warmUpId = warmUpId,
        )

        fun shown(
            name: String,
            next: GoalNextView = requireNotNull(goalNext(name).toView()),
        ) = ShownStop(TODAY_GOAL, next, next.next!!)

        /** The set while its next lesson is written, with the day's Review free to do meanwhile. */
        fun withReview(next: GoalNextView.Study): GoalNextView.Study = next.copy(review = studyNext("review-next").review)
    }
}
