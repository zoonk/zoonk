package com.zoonk.android.feature.player

import androidx.activity.ComponentActivity
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.GenerationEvent
import com.zoonk.android.data.GenerationSource
import com.zoonk.android.feature.catalog.FakeReadyLessonApi
import com.zoonk.android.feature.catalog.ReadyLessonStore
import com.zoonk.android.feature.player.model.LessonLoad
import com.zoonk.android.feature.player.model.LessonOutline
import com.zoonk.android.feature.wait.TryLessons
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.models.Generation
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.MutableSharedFlow
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class LessonOneWaitTest {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    private val events = MutableSharedFlow<GenerationEvent>(replay = 10)

    @Test
    fun lessonOnesOwnWaitTellsTalkBackOnceLessonOneIsReady() {
        val api = open(readiness = "generating")
        compose.onNodeWithText(appString(R.string.wait_writing_lesson_one)).assertExists()
        // TalkBack reads a polite region when its words change, never one that only appears with them.
        val region = compose.onNode(announcement("")).fetchSemanticsNode().id

        // The run's end only says to ask: readiness says it's written.
        api.readinessStates += "ready"
        events.tryEmit(GenerationEvent(at = 40_000, status = "completed", step = "lessonReady"))
        compose.waitForIdle()

        compose.onNodeWithText(appString(R.string.player_start_this_lesson)).assertExists()
        assertEquals(region, compose.onNode(announcement(appString(R.string.wait_lesson_one_ready))).fetchSemanticsNode().id)
    }

    @Test
    fun lessonOneAlreadyReadyWhenItsWaitOpensIsNotAnnounced() {
        open(readiness = "ready")

        compose.onNodeWithText(appString(R.string.player_start_this_lesson)).assertExists()
        compose.onNode(announcement("")).assertExists()
    }

    private fun announcement(words: String) =
        SemanticsMatcher.expectValue(SemanticsProperties.LiveRegion, LiveRegionMode.Polite) and hasContentDescription(words)

    private fun open(readiness: String): FakeLessonPlayerApi {
        val session = FakeSession(AuthenticatedSession("ana", "token-a", "local-a"))
        val cache = AppCache(session, CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate))
        val api = FakeLessonPlayerApi(LessonLoad.NotGenerated(OUTLINE)).apply { readinessStates += readiness }
        events.tryEmit(GenerationEvent(at = 0, status = "completed", step = "planLesson"))
        events.tryEmit(GenerationEvent(at = 6_000, status = "started", step = "writeLesson"))
        val generations =
            object : GenerationSource {
                override fun events(id: String) = events

                override suspend fun status(id: String) = Generation.Status.RUNNING
            }
        val viewModel = LessonWritingViewModel(OUTLINE.id, LessonPlayerStore(api, cache), { generations }, cache, session)
        val exits =
            object : LessonPlayerExits {
                override fun close() = Unit

                override fun open(route: AppRoute) = Unit

                override fun replace(route: AppRoute) = Unit
            }
        viewModel.open()
        compose.setContent {
            ZoonkTheme {
                LessonWaitingScreen(OUTLINE, viewModel, exits, readLesson = {
                }, lessons = TryLessons(ReadyLessonStore(FakeReadyLessonApi(), cache, session), play = {}))
                LaunchedEffect(viewModel) { viewModel.followReadiness() }
            }
        }
        compose.waitForIdle()
        return api
    }

    private companion object {
        val OUTLINE = LessonOutline("lesson-1", "Inside the hive", "Who does what among the queen, the workers and the drones.")
    }
}
