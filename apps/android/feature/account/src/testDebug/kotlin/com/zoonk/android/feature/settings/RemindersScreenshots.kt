package com.zoonk.android.feature.settings

import androidx.activity.ComponentActivity
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.test.isDialog
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.ANA
import com.zoonk.android.data.SessionState
import com.zoonk.android.data.account
import com.zoonk.android.data.waitFor
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.testing.captureRender
import com.zoonk.android.ui.testing.tapForRender
import com.zoonk.android.ui.testing.writeRender
import com.zoonk.android.ui.theme.ZoonkTheme
import kotlinx.coroutines.launch
import org.junit.Assume.assumeTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File

/**
 * The Reminders page, with the newsletter switch an account gets. Its review screenshots are written only on demand:
 * `--tests '*RemindersScreenshots*' --rerun -Pzoonk.shots=<folder>`.
 */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class RemindersScreenshots {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    private val folder = System.getProperty("zoonk.shots").orEmpty()

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phone() = capture("reminders-phone")

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun timePickerPhone() {
        assumeTrue("Pass -Pzoonk.shots=<folder> to write them", folder.isNotEmpty())
        show()
        compose.onNodeWithText(appString(R.string.reminders_change)).tapForRender()
        val file = File(folder, "reminder-time-picker.png").apply { parentFile?.mkdirs() }
        writeRender(file, compose.onNode(isDialog()).captureRender().asAndroidBitmap())
    }

    @Test
    @Config(qualifiers = "w411dp-h891dp-night-xxhdpi")
    fun phoneDark() = capture("reminders-phone-dark")

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun quietWithNewsletterOn() = capture("reminders-quiet-newsletter-on") { reminderWithPlan(on = true, quiet = true, newsletter = true) }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun noVerifiedAddress() = capture("reminders-no-newsletter") { reminderWithPlan(on = true, newsletter = null) }

    @Test
    @Config(qualifiers = "de-w360dp-h800dp-xxhdpi")
    fun smallPhoneGerman() = capture("reminders-small-phone-de")

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-xhdpi")
    fun tabletLandscape() = capture("reminders-tablet-land")

    private fun show(
        onNavigator: (AppNavigator) -> Unit = {},
        reminder: AppContainer.() -> Unit = { reminderWithPlan(on = true) },
    ) {
        val app = AppContainer.preview(compose.activity, account = account(ANA))
        app.scope.launch { app.sessions.restore() }
        compose.waitFor { app.sessions.state.value is SessionState.SignedIn }
        app.reminder()
        compose.setContent {
            val navigator = rememberAppNavigator()
            onNavigator(navigator)
            ZoonkTheme { RemindersScreen(app, navigator) }
        }
        compose.waitForIdle()
    }

    private fun capture(
        name: String,
        reminder: AppContainer.() -> Unit = { reminderWithPlan(on = true) },
    ) {
        assumeTrue("Pass -Pzoonk.shots=<folder> to write them", folder.isNotEmpty())
        show(reminder = reminder)
        val bitmap = compose.onRoot().captureRender().asAndroidBitmap()
        val file = File(folder, "$name.png").apply { parentFile?.mkdirs() }
        writeRender(file, bitmap)
    }
}
