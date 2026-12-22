package com.zoonk.android.app

import android.content.Context
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.StateRestorationTester
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.lifecycle.Lifecycle
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.data.BuildConfig
import com.zoonk.android.feature.update.AppUpdates
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.components.AlertDialog
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.OutlinedTextField
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.theme.ZoonkTheme
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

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

    @Test
    fun aLessonIsNeverCovered() {
        tooOld()
        app.updates.opened(isAtRest = false)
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
    fun aDialogTypedWordsAndAPhotoOnItsWayAreNeverCovered() {
        tooOld()
        app.updates.opened(isAtRest = false)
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
        app.updates.opened(isAtRest = false)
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
