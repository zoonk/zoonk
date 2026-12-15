package com.zoonk.android

import android.content.Intent
import android.net.Uri
import android.os.Bundle
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.isSelected
import androidx.compose.ui.test.junit4.ComposeTestRule
import androidx.compose.ui.test.junit4.v2.createEmptyComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.app.ZoonkApplication
import com.zoonk.android.navigation.LearnerAccess
import com.zoonk.android.ui.testing.appString
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.android.controller.ActivityController
import org.robolectric.annotation.Config
import org.robolectric.shadows.ShadowLooper

@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w411dp-h891dp")
class MainActivityTest {
    @get:Rule
    val rule: ComposeTestRule = createEmptyComposeRule()

    private fun link(url: String) = Intent(Intent.ACTION_VIEW, Uri.parse(url))

    /**
     * The real container restores the stored session off the main thread, and each step back on it waits for the main
     * looper, which Compose's idle checks run only once: the screens wait until the restore has settled.
     */
    private fun ActivityController<MainActivity>.restored(): ActivityController<MainActivity> {
        val app = (get().application as ZoonkApplication).container
        rule.waitUntil(RESTORE_TIMEOUT_MILLIS) {
            ShadowLooper.idleMainLooper()
            app.learnerAccess.value != LearnerAccess.Restoring
        }
        return this
    }

    @Test
    fun anAppLinkOpensOnLaunchAndWhileRunning() {
        val controller =
            Robolectric
                .buildActivity(
                    MainActivity::class.java,
                    link("https://zoonk.com/pt/start?goal=learn+piano"),
                ).setup()
                .restored()

        rule.onNodeWithText("learn piano").assertIsDisplayed()

        controller.newIntent(link("https://www.zoonk.com/plan-link/plan-2"))
        rule.onNodeWithText("learn piano").assertDoesNotExist()

        controller.get().onBackPressedDispatcher.onBackPressed()
        rule.onNodeWithText("learn piano").assertIsDisplayed()
    }

    @Test
    fun recreationDoesntOpenTheLaunchLinkAgain() {
        val controller =
            Robolectric
                .buildActivity(
                    MainActivity::class.java,
                    link("https://zoonk.com/start?goal=learn+piano"),
                ).setup()
                .restored()
        rule.onNodeWithText("learn piano").assertIsDisplayed()

        controller.get().onBackPressedDispatcher.onBackPressed()
        rule.onNode(hasText(appString(R.string.navigation_today)) and isSelected()).assertIsDisplayed()

        controller.recreate()
        rule.onNode(hasText(appString(R.string.navigation_today)) and isSelected()).assertIsDisplayed()
        rule.onNodeWithText("learn piano").assertDoesNotExist()
    }

    @Test
    fun aLinkLaunchAfterARestartWinsOverTheRestoredStack() {
        val before = Robolectric.buildActivity(MainActivity::class.java).setup().restored()
        rule.onNode(hasText(appString(R.string.navigation_today)) and isSelected()).assertIsDisplayed()
        val saved = Bundle()
        before
            .saveInstanceState(saved)
            .pause()
            .stop()
            .destroy()
        createdInThisProcess = false

        Robolectric.buildActivity(MainActivity::class.java, link("https://zoonk.com/start?goal=learn+piano")).setup(saved).restored()

        rule.onNodeWithText("learn piano").assertIsDisplayed()
    }

    @Test
    fun aReturnFromRecentsAfterARestartKeepsTheRestoredStack() {
        val before = Robolectric.buildActivity(MainActivity::class.java).setup().restored()
        rule.onNode(hasText(appString(R.string.navigation_today)) and isSelected()).assertIsDisplayed()
        val saved = Bundle()
        before
            .saveInstanceState(saved)
            .pause()
            .stop()
            .destroy()
        createdInThisProcess = false

        val fromRecents = link("https://zoonk.com/start?goal=learn+piano").addFlags(Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY)
        Robolectric.buildActivity(MainActivity::class.java, fromRecents).setup(saved).restored()

        rule.onNode(hasText(appString(R.string.navigation_today)) and isSelected()).assertIsDisplayed()
        rule.onNodeWithText("learn piano").assertDoesNotExist()
    }

    @Test
    fun aTappedReminderOpensToday() {
        val controller =
            Robolectric
                .buildActivity(
                    MainActivity::class.java,
                    link("https://zoonk.com/start?goal=learn+piano"),
                ).setup()
                .restored()
        rule.onNodeWithText("learn piano").assertIsDisplayed()

        controller.newIntent(Intent().putExtra("type", "study_reminder").putExtra("goalId", "5f0c1f7e-0d3a-4c55-9d1e-6f1b0a3c2d11"))

        rule.onNode(hasText(appString(R.string.navigation_today)) and isSelected()).assertIsDisplayed()
        rule.onNodeWithText("learn piano").assertDoesNotExist()
    }
}

private const val RESTORE_TIMEOUT_MILLIS = 10_000L
