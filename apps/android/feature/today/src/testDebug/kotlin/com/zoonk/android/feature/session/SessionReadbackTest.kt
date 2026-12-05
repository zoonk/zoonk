package com.zoonk.android.feature.session

import androidx.activity.ComponentActivity
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.test.assertHasClickAction
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.getUnclippedBoundsInRoot
import androidx.compose.ui.test.junit4.ComposeContentTestRule
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.feature.warmup.WarmUpStore
import com.zoonk.android.navigation.AppLink
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.testing.captureRender
import com.zoonk.android.ui.testing.writeRender
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.ApiJson
import com.zoonk.api.models.StudyBlock
import com.zoonk.api.models.StudySession
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Assume.assumeTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File

@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class SessionReadbackTest {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    @Test
    @Config(qualifiers = "w390dp-h850dp-xxhdpi")
    fun aCompletedBlockLinkStartsAtUpNextAndKeepsTheSavedStoryBehindIt() = readBack("phone")

    @Test
    @Config(qualifiers = "w800dp-h920dp-night-xhdpi", fontScale = 2f)
    fun readBackInDarkAtLargeText() {
        assumeTrue(!System.getProperty("zoonk.shots").isNullOrEmpty())
        readBack("expanded-dark-font200")
    }

    @Test
    @Config(qualifiers = "w390dp-h850dp-night-xxhdpi", fontScale = 2f)
    fun readBackOnAPhoneAtLargeText() {
        assumeTrue(!System.getProperty("zoonk.shots").isNullOrEmpty())
        readBack("phone-dark-font200")
    }

    private fun readBack(size: String) {
        val completed = blockId(0)
        val saved =
            decodeFixture<StudySession>(
                "study-session",
                "blocks" to
                    studyBlocks(StudyBlock.Kind.LEARN to StudyBlock.Status.COMPLETED, StudyBlock.Kind.LEARN to StudyBlock.Status.PENDING),
                "nextBlockId" to blockId(1).toString(),
                "nextPosition" to 1,
                "goalId" to GOAL.toString(),
            )
        val session =
            saved.copy(
                current = true,
                state = StudySession.State.UNDERWAY,
                sessionBar = saved.sessionBar.copy(completed = 1, total = 2),
            )
        val route = AppLink.parse("https://www.zoonk.com/session?block=$completed") as AppRoute.Session
        val api =
            FakeStudyApi().apply {
                story =
                    ApiJson.decodeFromString(
                        """{"completionId":"$completed","version":1,"beats":[
                        {"id":"done:$completed","kind":"done","brainPower":30,"correct":2,"netScore":null,"seconds":120,"taskKind":"learn","total":2}
                        ]}""",
                    )
            }
        val signIn = FakeSession(AuthenticatedSession("ana", "token", "local"))
        val cache = AppCache(signIn, CoroutineScope(Dispatchers.Main.immediate))
        val study = StudySessionStore(api, cache) { "UTC" }
        val model =
            SessionViewModel(
                StudyOpener(api, api::writeLesson, cache) { "UTC" },
                study,
                cache,
                readiness = { _, _ -> error("The next lesson is written") },
                generations = { error("The next lesson is written") },
            )
        val warmUps = WarmUpStore({ _, _ -> error("The next lesson is written") }, cache, signIn)
        val next = session.blocks[1].toDayStep().copy(screen = StudyBlock.Screen.LESSON, title = "Inside the nucleus", estimatedMinutes = 6)
        compose.setContent {
            ZoonkTheme {
                val navigator = rememberAppNavigator()
                SessionReadback(session, route.blockId, study, navigator) { story ->
                    NextStop(
                        viewModel = model,
                        day = session.toDayView(),
                        step = next,
                        goalId = session.goalId,
                        notWritten = null,
                        alternative = null,
                        refresh = {},
                        onStop = { model.stop(session.id) },
                        navigator = navigator,
                        warmUps = warmUps,
                        story = story,
                    )
                }
            }
        }

        compose.onNodeWithText("Inside the nucleus").assertIsDisplayed()
        compose.onNodeWithText(appString(R.string.session_next_start)).assertIsDisplayed()
        compose.onNodeWithText(appString(R.string.session_next_stop)).assertIsDisplayed()
        capture("readback-next-$size")
        compose.assertUpNextActionsInOneRow()
        compose.onNodeWithContentDescription(appString(R.string.navigation_back)).performClick()
        compose.onNodeWithText(appString(R.string.player_lesson_complete)).assertIsDisplayed()
        capture("readback-lesson-$size")
        assertEquals(listOf(CompletedStudyBlock(session.id, completed)), api.storyReads)
        assertTrue(api.targets.isEmpty())
    }

    private fun capture(name: String) {
        val folder = System.getProperty("zoonk.shots").orEmpty()
        if (folder.isEmpty()) return
        val picture = compose.onRoot().captureRender().asAndroidBitmap()
        writeRender(File(folder, "$name.png").apply { parentFile?.mkdirs() }, picture)
    }
}

internal fun ComposeContentTestRule.assertUpNextActionsInOneRow() {
    val back = onNodeWithContentDescription(appString(R.string.navigation_back)).getUnclippedBoundsInRoot()
    val stop = onNodeWithText(appString(R.string.session_next_stop)).assertHasClickAction().getUnclippedBoundsInRoot()
    val start = onNodeWithText(appString(R.string.session_next_start)).getUnclippedBoundsInRoot()
    val centers = listOf(back, stop, start).map { (it.top.value + it.bottom.value) / 2 }
    assertTrue("Back, Stop for today and Start should share a row: $centers", centers.max() - centers.min() <= 1f)
    assertTrue("Back, Stop for today and Start should be in that order", back.right <= stop.left && stop.right <= start.left)
}
