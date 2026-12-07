package com.zoonk.android.feature.settings

import android.os.Looper
import androidx.activity.ComponentActivity
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.test.isRoot
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onLast
import androidx.compose.ui.test.onNodeWithText
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.ANA
import com.zoonk.android.data.SessionState
import com.zoonk.android.data.account
import com.zoonk.android.feature.certificates.CertificatesScreen
import com.zoonk.android.feature.feedback.HelpScreen
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.testing.captureRender
import com.zoonk.android.ui.testing.tapForRender
import com.zoonk.android.ui.testing.writeRender
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.ApiJson
import com.zoonk.api.models.Goal
import com.zoonk.api.models.LearningProfile
import kotlinx.coroutines.launch
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File

/** Profile, Preferences, Reminders, Help (its Follow Zoonk sheet open too) and an empty Certificates for a signed-in learner, written only with `-Pzoonk.shots=<folder>`. No goldens. */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class AccountPagesScreenshots {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    private val folder = System.getProperty("zoonk.shots").orEmpty()

    @Before
    fun onlyOnDemand() = assumeTrue("Pass -Pzoonk.shots=<folder> to write them", folder.isNotEmpty())

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun profile() = capture("profile-phone") { app, navigator -> ProfileScreen(app, navigator) }

    @Test
    @Config(qualifiers = "w411dp-h891dp-night-xxhdpi")
    fun profileDark() = capture("profile-phone-dark") { app, navigator -> ProfileScreen(app, navigator) }

    @Test
    @Config(qualifiers = "w360dp-h800dp-xxhdpi", fontScale = 2f)
    fun profileLargeText() = capture("profile-large-text") { app, navigator -> ProfileScreen(app, navigator) }

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-xhdpi")
    fun profileWide() = capture("profile-wide") { app, navigator -> ProfileScreen(app, navigator) }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun preferences() =
        capture("preferences-phone", {
            learningProfile.profile.replace(PROFILE)
        }) { app, navigator -> PreferencesScreen(app, navigator) }

    @Test
    @Config(qualifiers = "w411dp-h891dp-night-xxhdpi")
    fun preferencesDark() =
        capture("preferences-phone-dark", {
            learningProfile.profile.replace(PROFILE)
        }) { app, navigator -> PreferencesScreen(app, navigator) }

    @Test
    @Config(qualifiers = "w360dp-h800dp-xxhdpi", fontScale = 2f)
    fun preferencesLargeText() =
        capture(
            "preferences-large-text",
            { learningProfile.profile.replace(PROFILE) },
        ) { app, navigator -> PreferencesScreen(app, navigator) }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun reminders() =
        capture("account-reminders-phone", { reminderWithPlan(on = true) }) { app, navigator -> RemindersScreen(app, navigator) }

    @Test
    @Config(qualifiers = "w411dp-h891dp-night-xxhdpi")
    fun remindersDark() =
        capture("account-reminders-phone-dark", { reminderWithPlan(on = true) }) { app, navigator -> RemindersScreen(app, navigator) }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun remindersOff() = capture("reminders-off", { reminderWithPlan(on = false) }) { app, navigator -> RemindersScreen(app, navigator) }

    @Test
    @Config(qualifiers = "w360dp-h800dp-xxhdpi", fontScale = 2f)
    fun remindersLargeText() =
        capture("reminders-large-text", {
            reminderWithPlan(on = true)
        }) { app, navigator -> RemindersScreen(app, navigator) }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun help() = capture("account-help-phone") { app, navigator -> HelpScreen(app, navigator) }

    @Test
    @Config(qualifiers = "w411dp-h891dp-night-xxhdpi")
    fun helpDark() = capture("help-phone-dark") { app, navigator -> HelpScreen(app, navigator) }

    @Test
    @Config(qualifiers = "w360dp-h800dp-xxhdpi", fontScale = 2f)
    fun helpLargeText() = capture("help-large-text") { app, navigator -> HelpScreen(app, navigator) }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun helpFollow() =
        capture("help-follow", open = appString(R.string.feedback_follow_zoonk)) { app, navigator -> HelpScreen(app, navigator) }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun certificatesNext() = capture("certificates-next", { withGoals(EXAM_GOAL) }) { app, navigator -> CertificatesScreen(app, navigator) }

    @Test
    @Config(qualifiers = "w411dp-h891dp-night-xxhdpi")
    fun certificatesNextDark() =
        capture("certificates-next-dark", { withGoals(EXAM_GOAL) }) { app, navigator -> CertificatesScreen(app, navigator) }

    @Test
    @Config(qualifiers = "w360dp-h800dp-xxhdpi", fontScale = 2f)
    fun certificatesNextLargeText() =
        capture("certificates-next-large-text", { withGoals(EXAM_GOAL) }) { app, navigator -> CertificatesScreen(app, navigator) }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun certificatesNone() = capture("certificates-none", { withGoals() }) { app, navigator -> CertificatesScreen(app, navigator) }

    private fun AppContainer.withGoals(vararg goals: String) {
        certificates.certificates.replace(emptyList())
        certificates.goals.replace(goals.map { ApiJson.decodeFromString<Goal>(it) })
    }

    private fun capture(
        name: String,
        prepare: AppContainer.() -> Unit = {},
        open: String? = null,
        screen: @Composable (AppContainer, AppNavigator) -> Unit,
    ) {
        val app = AppContainer.preview(compose.activity, account = account(ANA))
        app.scope.launch { app.sessions.restore() }
        repeat(RESTORE_TRIES) {
            shadowOf(Looper.getMainLooper()).idle()
            if (app.sessions.state.value is SessionState.SignedIn) return@repeat
            Thread.sleep(RESTORE_WAIT_MILLIS)
        }
        check(app.sessions.state.value is SessionState.SignedIn)
        app.prepare()
        compose.setContent { ZoonkTheme { screen(app, rememberAppNavigator()) } }
        compose.waitForIdle()
        open?.let {
            compose.onNodeWithText(it).tapForRender()
            compose.waitForIdle()
        }
        val bitmap =
            compose
                .onAllNodes(isRoot())
                .onLast()
                .captureRender()
                .asAndroidBitmap()
        writeRender(File(folder, "$name.png").apply { parentFile?.mkdirs() }, bitmap)
    }

    private companion object {
        val PROFILE: LearningProfile by lazy {
            ApiJson.decodeFromString(
                """{"activeGoalId":null,"availableGlasses":["round"],"homeCountry":null,"homeCountryName":null,"suggested":[],
                   "buddy":{"glasses":"round","kind":"zu","name":null,"picked":false},"shareUsageData":null,"soundsEnabled":true}""",
            )
        }
        val EXAM_GOAL =
            """
            {"createdAt":"2026-11-03T00:00:00.000Z","dailyMinutes":20,"details":{},"examBlueprintId":null,
             "id":"$PLAN_GOAL","isActive":true,"kind":"exam","language":"en",
             "plan":{"currentPhase":null,"endDate":"2027-11-14","lessonsDone":1,"lessonsTotal":240,"phaseCount":3,"ready":true},
             "primaryCourseId":null,"prompt":"ENEM 2027","status":"active","studyDays":[1,2,3],"studyTime":null,
             "targetDate":null,"targetLanguage":null,"targetRegion":null,"regionChoices":[],"readingScript":null,"scriptChoices":[],"contentCountry":null,"countryDependent":false,
             "examCountry":null,"examplesCountry":null,"languageCountry":{"code":"BR","name":"Brazil"},"suggested":[],"timezone":null,
             "title":"ENEM 2027","displayName":"ENEM 2027"}
            """.trimIndent()
        const val RESTORE_TRIES = 100
        const val RESTORE_WAIT_MILLIS = 20L
    }
}
