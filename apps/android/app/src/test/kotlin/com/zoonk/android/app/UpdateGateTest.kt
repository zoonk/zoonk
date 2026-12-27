package com.zoonk.android.app

import android.content.Context
import androidx.activity.ComponentActivity
import androidx.activity.ComponentDialog
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.StateRestorationTester
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.lifecycle.Lifecycle
import androidx.navigationevent.NavigationEventInfo
import androidx.navigationevent.compose.NavigationBackHandler
import androidx.navigationevent.compose.rememberNavigationEventState
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.data.BuildConfig
import com.zoonk.android.feature.update.AppUpdates
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.components.AlertDialog
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ModalBottomSheet
import com.zoonk.android.ui.components.OutlinedTextField
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.theme.ZoonkTheme
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.shadows.ShadowDialog

/** A build that's too old, with an update in the store, as the app opens or comes back. */
@RunWith(AndroidJUnit4::class)
class UpdateGateTest {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    private lateinit var app: AppContainer
    private lateinit var navigator: AppNavigator
    private var isAwaitingResult = false

    private val button get() = compose.onNodeWithText(appString(R.string.player_update_app))

    /** What the last answers left on the device. */
    private fun tooOld() {
        val kept = compose.activity.getSharedPreferences(AppUpdates.FILE, Context.MODE_PRIVATE).edit()
        listOf(AppUpdates.REQUIRED_FOR, AppUpdates.AVAILABLE_FOR).forEach { kept.putString(it, BuildConfig.VERSION_NAME) }
        kept.commit()
        app = AppContainer.preview(compose.activity)
    }

    @Composable
    private fun Window(content: @Composable () -> Unit) {
        navigator = rememberAppNavigator()
        ZoonkTheme {
            CompositionLocalProvider(LocalOpenWork provides remember { OpenWork() }) {
                UpdateGate(app, navigator, { isAwaitingResult }, content)
            }
        }
    }

    /** The app is already open, so the window comes up without deciding again. */
    private fun alreadyOpen() {
        val window = { false }
        app.updates.opened(isAtRest = window)
        app.updates.closed(window)
    }

    private fun comeBack() {
        compose.activityRule.scenario.moveToState(Lifecycle.State.CREATED)
        app.updates.left()
        compose.activityRule.scenario.moveToState(Lifecycle.State.RESUMED)
        compose.waitForIdle()
    }

    @Test
    fun itCoversTheAppAndWhatIsUnderItIsKeptUntilItGoes() {
        tooOld()
        compose.setContent {
            Window {
                var taps by remember { mutableIntStateOf(0) }
                Button(onClick = { taps++ }) { Text("Taps: $taps") }
            }
        }
        button.assertIsDisplayed()
        compose.onNodeWithText("Taps: 0").assertDoesNotExist()

        compose.runOnUiThread { app.updates.answered(isRequired = false) }
        compose.waitForIdle()
        button.assertDoesNotExist()
        compose.onNodeWithText("Taps: 0").performClick()

        compose.runOnUiThread { app.updates.answered(isRequired = true) }
        comeBack()
        button.assertIsDisplayed()

        compose.runOnUiThread { app.updates.answered(isRequired = false) }
        compose.waitForIdle()
        compose.onNodeWithText("Taps: 1").assertIsDisplayed()
    }

    @Test
    fun backLeavesTheApp() {
        tooOld()
        var handled = 0
        compose.setContent { Window { BackHandler { handled++ } } }
        button.assertIsDisplayed()

        compose.runOnUiThread { compose.activity.onBackPressedDispatcher.onBackPressed() }

        assertEquals(0, handled)
        assertTrue(compose.activity.isFinishing)
    }

    /** As the app's navigation listens for back: once, where it was first composed. */
    @Composable
    private fun Navigation(onBack: () -> Unit) =
        NavigationBackHandler(rememberNavigationEventState(NavigationEventInfo.None), onBackCompleted = onBack)

    @Test
    fun backLeavesAnAppThatWasOpenBeforeIt() {
        tooOld()
        alreadyOpen()
        var handled = 0
        compose.setContent { Window { Navigation { handled++ } } }
        comeBack()
        button.assertIsDisplayed()

        compose.runOnUiThread { compose.activity.onBackPressedDispatcher.onBackPressed() }

        assertEquals(0, handled)
        assertTrue(compose.activity.isFinishing)
    }

    @Test
    fun backAnswersTheAppAgainOnceItGoes() {
        tooOld()
        var handled = 0
        compose.setContent { Window { Navigation { handled++ } } }
        button.assertIsDisplayed()

        compose.runOnUiThread { app.updates.answered(isRequired = false) }
        compose.waitForIdle()
        compose.runOnUiThread { compose.activity.onBackPressedDispatcher.onBackPressed() }

        assertEquals(1, handled)
    }

    @OptIn(ExperimentalMaterial3Api::class)
    @Test
    fun backClosesASheet() {
        tooOld()
        alreadyOpen()
        var isOpen by mutableStateOf(true)
        compose.setContent { Window { if (isOpen) ModalBottomSheet(onDismissRequest = { isOpen = false }) { Text("Sheet") } } }
        compose.onNodeWithText("Sheet").assertIsDisplayed()

        compose.runOnUiThread { (ShadowDialog.getLatestDialog() as ComponentDialog).onBackPressedDispatcher.onBackPressed() }
        compose.waitForIdle()

        compose.onNodeWithText("Sheet").assertDoesNotExist()
    }

    @Test
    fun aLessonIsNeverCovered() {
        tooOld()
        alreadyOpen()
        compose.setContent { Window { Text("Lesson") } }
        compose.runOnUiThread { navigator.open(AppRoute.Lesson("lesson")) }

        comeBack()
        compose.onNodeWithText("Lesson").assertIsDisplayed()
        button.assertDoesNotExist()

        // Closing it isn't an opening, so the way on after a lesson isn't cut short either.
        compose.runOnUiThread { navigator.closeTask() }
        compose.waitForIdle()
        button.assertDoesNotExist()

        comeBack()
        button.assertIsDisplayed()
    }

    @Test
    fun aLessonInAnotherWindowIsNeverCovered() {
        tooOld()
        alreadyOpen()
        lateinit var other: AppNavigator
        compose.setContent {
            Column {
                Window { Text("Idle") }
                navigator.let { idle ->
                    Window { Text("Lesson") }
                    other = navigator
                    navigator = idle
                }
            }
        }
        compose.runOnUiThread { other.open(AppRoute.Lesson("lesson")) }

        comeBack()
        compose.onNodeWithText("Idle").assertIsDisplayed()
        compose.onNodeWithText("Lesson").assertIsDisplayed()

        compose.runOnUiThread { other.closeTask() }
        comeBack()
        compose.onNodeWithText("Idle").assertDoesNotExist()

        // A link opened a lesson in the window under the screen.
        compose.runOnUiThread { other.open(AppRoute.Lesson("lesson")) }
        compose.waitForIdle()
        compose.onNodeWithText("Lesson").assertIsDisplayed()
    }

    @Test
    fun aDialogTypedWordsAndAPhotoOnItsWayAreNeverCovered() {
        tooOld()
        alreadyOpen()
        var words by mutableIntStateOf(1)
        var dialog by mutableIntStateOf(0)
        compose.setContent {
            Window {
                if (words == 1) OutlinedTextField(rememberTextFieldState("half a question"))
                if (dialog == 1) AlertDialog(onDismissRequest = {}, confirmButton = {})
            }
        }

        comeBack()
        button.assertDoesNotExist()

        words = 0
        dialog = 1
        comeBack()
        button.assertDoesNotExist()

        dialog = 0
        isAwaitingResult = true
        comeBack()
        button.assertDoesNotExist()

        isAwaitingResult = false
        comeBack()
        button.assertIsDisplayed()
    }

    @Test
    fun wordsStillOpenWhenAndroidReclaimedTheProcessAreNotCoveredBeforeTheyAreBack() {
        tooOld()
        alreadyOpen()
        var restoresLate = false
        val tester = StateRestorationTester(compose)
        tester.setContent { Window { if (!restoresLate) OutlinedTextField(rememberTextFieldState("half a question")) } }
        compose.waitForIdle()

        restoresLate = true
        app.updates.left()
        tester.emulateSavedInstanceStateRestore()

        button.assertDoesNotExist()
    }
}
