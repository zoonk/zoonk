package com.zoonk.android.feature.session

import android.content.pm.ActivityInfo
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.assertCountEquals
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.junit4.v2.createEmptyComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.feature.story.StoryEnd
import com.zoonk.android.feature.story.UpNextStory
import com.zoonk.android.feature.story.queue
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.testing.appPlural
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.testing.setWindowQualifiers
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.models.StudyBlock
import com.zoonk.api.models.StudyBlockCompletion
import com.zoonk.api.models.StudyBlockOpeningTarget
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import java.util.UUID

@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w390dp-h850dp")
class StoryUpNextVisitTest {
    @get:Rule
    val compose = createEmptyComposeRule()

    @Test fun startSuccessSurvivesRecreation() = exercise(Move.Start, fails = false, leaves = false)

    @Test fun startFailureSurvivesRecreation() = exercise(Move.Start, fails = true, leaves = false)

    @Test fun stopSuccessSurvivesRecreation() = exercise(Move.Stop, fails = false, leaves = false)

    @Test fun stopFailureSurvivesRecreation() = exercise(Move.Stop, fails = true, leaves = false)

    @Test fun startSuccessStaysBehindWhenLeaving() = exercise(Move.Start, fails = false, leaves = true)

    @Test fun startFailureStaysBehindWhenLeaving() = exercise(Move.Start, fails = true, leaves = true)

    @Test fun stopSuccessStaysBehindWhenLeaving() = exercise(Move.Stop, fails = false, leaves = true)

    @Test fun stopFailureStaysBehindWhenLeaving() = exercise(Move.Stop, fails = true, leaves = true)

    private fun exercise(
        move: Move,
        fails: Boolean,
        leaves: Boolean,
    ) {
        val application = RuntimeEnvironment.getApplication()
        shadowOf(application.packageManager).addOrUpdateActivity(
            ActivityInfo().apply {
                name = UpNextVisitActivity::class.java.name
                packageName = application.packageName
            },
        )
        val request = HeldMove(fails, move)
        VisitFixture.visible = true
        VisitFixture.routes.clear()
        VisitFixture.app = AppContainer.preview(application)
        val session = FakeSession(AuthenticatedSession("ana", "token", "local"))
        val cache = AppCache(session, CoroutineScope(Dispatchers.Main.immediate))
        VisitFixture.opener = StudyOpener(request.api, request.fake::writeLesson, cache) { "UTC" }
        ActivityScenario.launch(UpNextVisitActivity::class.java).use { scenario ->
            if (move == Move.Stop) {
                val title = appPlural(R.plurals.session_block_fix_mistakes, 3, 3)
                compose.onNodeWithContentDescription(appString(R.string.today_step_more_options, title)).performClick()
            }
            compose.onNodeWithText(move.label).performClick()
            compose.waitUntil { request.calls == 1 }
            compose.waitForIdle()
            if (move == Move.Stop) compose.onNodeWithText(Move.Start.label).assertIsNotEnabled()
            if (leaves) {
                VisitFixture.visible = false
                compose.waitForIdle()
            } else {
                setWindowQualifiers("w800dp-h900dp")
                scenario.recreate()
                compose.waitForIdle()
            }
            request.gate.complete(Unit)
            compose.waitUntil { request.answered }
            compose.waitForIdle()
            if (leaves) {
                VisitFixture.visible = true
                compose.waitForIdle()
            }
            if (!leaves && !fails) {
                compose.waitUntil { VisitFixture.routes.isNotEmpty() }
                assertEquals(listOf(move.route), VisitFixture.routes)
                scenario.recreate()
                compose.waitForIdle()
            }

            assertEquals(if (leaves || fails) emptyList() else listOf(move.route), VisitFixture.routes)
            compose.onAllNodesWithText(move.error).assertCountEquals(if (!leaves && fails) 1 else 0)
            assertEquals(1, request.calls)
        }
    }

    private enum class Move(
        private val labelId: Int,
        private val errorId: Int,
        val route: AppRoute,
    ) {
        Start(R.string.session_next_start, R.string.today_open_failed, AppRoute.MistakePractice(blockId = BLOCK, sessionId = SESSION)),
        Stop(R.string.session_next_stop, R.string.session_next_stop_failed, AppRoute.Session(sessionId = SESSION, stopped = true)),
        ;

        val label: String get() = appString(labelId)
        val error: String get() = appString(errorId)
    }

    private class HeldMove(
        fails: Boolean,
        move: Move,
    ) {
        val gate = CompletableDeferred<Unit>()
        var calls = 0
            private set
        var answered = false
            private set
        val fake =
            FakeStudyApi().apply {
                openings = listOf(opening("mistakesPractice", "blockId" to BLOCK, "sessionId" to SESSION))
            }
        val api =
            object : StudyApi by fake {
                override suspend fun openBlock(
                    session: AuthenticatedSession,
                    target: StudyBlockOpeningTarget,
                    timeZone: String,
                ) = answer(Move.Start) { fake.openBlock(session, target, timeZone) }

                override suspend fun stop(
                    session: AuthenticatedSession,
                    sessionId: UUID,
                    timeZone: String,
                ) = answer(Move.Stop) { fake.stop(session, sessionId, timeZone) }

                private suspend fun <T> answer(
                    action: Move,
                    result: suspend () -> T,
                ): T {
                    assertEquals(move, action)
                    calls++
                    gate.await()
                    answered = true
                    if (fails) throw ApiException(ApiError.Unavailable)
                    return result()
                }
            }
    }
}

private const val SESSION = "5f0c1f7e-0d3a-4c55-9d1e-6f1b0a3c2d02"
private const val BLOCK = "5f0c1f7e-0d3a-4c55-9d1e-6f1b0a3c2d01"

private object VisitFixture {
    var visible by mutableStateOf(true)
    lateinit var opener: StudyOpener
    lateinit var app: AppContainer
    val routes = mutableListOf<AppRoute>()
    private val block = fixture("study-block", "id" to BLOCK, "kind" to "practice", "screen" to "mistakesPractice", "questions" to 3)
    val queue =
        decodeFixture<StudyBlockCompletion>(
            "study-block-completion",
            "sessionId" to SESSION,
            "blocks" to studyBlocks(StudyBlock.Kind.LEARN to StudyBlock.Status.COMPLETED),
            "next" to
                buildJsonObject {
                    put("block", block)
                    put("opensInPlayer", false)
                    put("target", opening("block", "blockId" to BLOCK))
                },
        ).queue
}

class UpNextVisitActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            ZoonkTheme {
                val navigator = rememberAppNavigator()
                if (VisitFixture.visible) {
                    StoryUpNext(
                        UpNextStory(VisitFixture.queue, StoryEnd(false, {}, 2, 1, {}), extra = null),
                        VisitFixture.app,
                        navigator,
                        VisitFixture.opener,
                        onLeave = { VisitFixture.routes += it },
                    )
                }
            }
        }
    }
}
