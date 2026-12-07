package com.zoonk.android.app

import androidx.activity.ComponentActivity
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onRoot
import androidx.navigation3.runtime.NavEntry
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.data.ANA
import com.zoonk.android.data.SessionState
import com.zoonk.android.data.account
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.scaffold.TabRootScaffold
import com.zoonk.android.ui.testing.captureRender
import com.zoonk.android.ui.testing.writeRender
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.models.LearnerSummaryGoal
import com.zoonk.api.models.LearnerSummaryLevel
import kotlinx.coroutines.launch
import org.junit.Assume.assumeTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File
import java.util.Locale
import java.util.UUID

@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class LevelLinkScreenshots {
    @get:Rule val compose = createAndroidComposeRule<ComponentActivity>()

    @Test
    @Config(qualifiers = "w360dp-h800dp-xhdpi")
    fun phone() = capture("phone")

    @Test
    @Config(qualifiers = "w360dp-h800dp-xhdpi")
    fun phoneAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        capture("phone-font200")
    }

    @Test
    @Config(qualifiers = "w1280dp-h900dp-land-xhdpi")
    fun drawer() = capture("drawer")

    @Test
    @Config(qualifiers = "w1280dp-h900dp-land-xhdpi")
    fun drawerAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        capture("drawer-font200")
    }

    private fun capture(name: String) {
        val folder = System.getProperty("zoonk.shots").orEmpty()
        assumeTrue("Pass -Pzoonk.shots=<folder> to write them", folder.isNotEmpty())
        val app = AppContainer.preview(compose.activity, account = account(ANA))
        app.scope.launch { app.sessions.restore() }
        compose.waitUntil(5_000) { app.sessions.state.value is SessionState.SignedIn }

        var dark by mutableStateOf(false)
        val learner =
            everyPlace.copy(
                activeGoalId = GOAL.id,
                goals = listOf(GOAL),
                nextChangeAt = System.currentTimeMillis() + 3_600_000,
            )
        app.learnerSummary.summary.replace(learner.copy(level = LearnerSummaryLevel(BELTS.first(), 10)))
        compose.setContent {
            val navigator = rememberAppNavigator()
            ZoonkTheme(darkTheme = dark) {
                WithTabRootBar(app, navigator) {
                    AppShell(
                        navigator,
                        entryProvider = { key -> NavEntry(key) { TabRootScaffold { Box(Modifier.padding(it)) } } },
                        onSendFeedback = {},
                        summary = learner,
                    )
                }
            }
        }

        for (night in listOf(false, true)) {
            dark = night
            for (belt in BELTS) {
                app.learnerSummary.summary.replace(learner.copy(level = LearnerSummaryLevel(belt, 10)))
                val scheme = if (night) "dark" else "light"
                val file = File(folder, "$name-$scheme-${belt.name.lowercase(Locale.ROOT)}.png")
                writeRender(file, compose.onRoot().captureRender().asAndroidBitmap())
            }
        }
    }

    private companion object {
        val BELTS = listOf(LearnerSummaryLevel.Color.WHITE, LearnerSummaryLevel.Color.YELLOW, LearnerSummaryLevel.Color.BLACK)
        val GOAL =
            LearnerSummaryGoal(
                audience = null,
                courseChapterId = null,
                courseId = null,
                courseLevel = null,
                dailyMinutes = 20,
                daysLeft = null,
                id = UUID.fromString("653384fa-c06b-4b52-9e4d-abfb54dd1959"),
                isActive = true,
                isSettingUp = false,
                kind = LearnerSummaryGoal.Kind.LEARN,
                language = "en",
                languageFlag = null,
                regionChoices = emptyList(),
                readingScript = null,
                scriptChoices = emptyList(),
                contentCountry = null,
                countryDependent = false,
                examCountry = null,
                examplesCountry = null,
                languageCountry = null,
                suggested = emptyList(),
                status = LearnerSummaryGoal.Status.ACTIVE,
                targetDate = null,
                targetDateEstimated = false,
                targetLanguage = null,
                targetRegion = null,
                title = "Understand the stock market",
                displayName = "Understand the stock market",
            )
    }
}
