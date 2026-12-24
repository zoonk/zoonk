package com.zoonk.android.app

import android.content.pm.ActivityInfo
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarResult
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.ComposeTestRule
import androidx.compose.ui.test.junit4.v2.createEmptyComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTextInput
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.data.FakeSession
import com.zoonk.android.feature.feedback.FeedbackSender
import com.zoonk.android.feature.feedback.FeedbackSheet
import com.zoonk.android.feature.feedback.rememberSendFeedback
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.theme.ZoonkTheme
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.launch
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w411dp-h891dp")
class AppSnackbarsTest {
    @get:Rule
    val rule: ComposeTestRule = createEmptyComposeRule()

    private lateinit var scenario: ActivityScenario<SnackbarTestActivity>

    @After
    fun close() = scenario.close()

    private fun launchWindow(answer: CompletableDeferred<Unit>) {
        val application = RuntimeEnvironment.getApplication()
        shadowOf(application.packageManager).addOrUpdateActivity(
            ActivityInfo().apply {
                name = SnackbarTestActivity::class.java.name
                packageName = application.packageName
            },
        )
        SnackbarTest.app = AppContainer.preview(application)
        SnackbarTest.sender = FeedbackSender({ _, _ -> answer.await() }, FakeSession(null))
        scenario = ActivityScenario.launch(SnackbarTestActivity::class.java)
    }

    @Test
    fun withdrawingAnActionLeavesTheNextOneUsableOnceAcrossRecreation() {
        launchWindow(CompletableDeferred())
        val app = SnackbarTest.app
        val undo = appString(R.string.memory_undo)
        val results = mutableListOf<SnackbarResult>()
        val first =
            app.scope.launch {
                results += app.snackbars.showForResult(R.string.memory_removed, R.string.memory_undo)
            }
        rule.onNodeWithText(undo).assertIsDisplayed()
        rule.runOnIdle {
            app.scope.launch {
                results += app.snackbars.showForResult(R.string.memory_undo_retry, R.string.memory_undo)
            }
            first.cancel()
        }
        rule.onNodeWithText(appString(R.string.memory_undo_retry)).assertIsDisplayed()
        rule.waitForIdle()
        scenario.recreate()
        rule.onNodeWithText(undo).performClick()
        rule.waitForIdle()
        scenario.recreate()
        rule.onNodeWithText(undo).assertDoesNotExist()
        assertEquals(listOf(SnackbarResult.ActionPerformed), results)
    }

    @Test
    fun aSnackbarForWorkThatOutlivesItsWindowShowsInTheNextOne() {
        val answer = CompletableDeferred<Unit>()
        launchWindow(answer)
        rule.runOnIdle { SnackbarTest.sheet.open() }
        rule.onNodeWithText(appString(R.string.feedback_message)).performTextInput("The timer skips a second")
        rule.onNodeWithText(appString(R.string.feedback_email)).performTextInput("ana@example.com")
        rule.onNodeWithText(appString(R.string.feedback_send)).performClick()

        scenario.recreate()
        answer.complete(Unit)
        rule.onNodeWithText(THANKS).assertIsDisplayed()

        scenario.recreate()
        rule.onNodeWithText(THANKS).assertIsDisplayed()
    }

    private companion object {
        val THANKS get() = appString(R.string.feedback_thanks)
    }
}

/** Outlives [SnackbarTestActivity]'s recreations, as the app's container does. */
object SnackbarTest {
    lateinit var app: AppContainer
    lateinit var sender: FeedbackSender
    lateinit var sheet: FeedbackSheet
}

class SnackbarTestActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            ZoonkTheme {
                val snackbars = rememberWindowSnackbars(SnackbarTest.app.snackbars)

                CompositionLocalProvider(LocalSnackbarHostState provides snackbars) {
                    SnackbarTest.sheet = rememberSendFeedback(SnackbarTest.app, "test", SnackbarTest.sender)
                    SnackbarHost(snackbars)
                }
            }
        }
    }
}
