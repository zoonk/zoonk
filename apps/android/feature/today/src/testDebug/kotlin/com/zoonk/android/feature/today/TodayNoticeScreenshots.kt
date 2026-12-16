package com.zoonk.android.feature.today

import android.graphics.Bitmap
import androidx.activity.ComponentActivity
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.material3.Surface
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onFirst
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.unit.dp
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.SignInResult
import com.zoonk.android.data.account
import com.zoonk.android.feature.account.VisitorWelcome
import com.zoonk.android.feature.language.LanguagePracticeNotice
import com.zoonk.android.feature.onboarding.FakeOnboardingApi
import com.zoonk.android.feature.onboarding.GOAL_ID
import com.zoonk.android.feature.onboarding.OnboardingStore
import com.zoonk.android.feature.onboarding.uploadAllowance
import com.zoonk.android.feature.onboarding.uploadAskOf
import com.zoonk.android.feature.research.SourceChangeNotice
import com.zoonk.android.feature.research.UploadRequestNotice
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.components.SuggestionLayout
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.testing.captureRender
import com.zoonk.android.ui.testing.tapForRender
import com.zoonk.android.ui.testing.writeRender
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.models.AllowanceResponse
import com.zoonk.api.models.LanguageTodayPronunciation
import com.zoonk.api.models.TodayUploadRequest
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File
import java.util.UUID

/**
 * Review screenshots of what Today shows a visitor and of its notices about an exam's documents and a language's practice,
 * written only on demand: `./gradlew :feature:today:testDebugUnitTest --tests '*TodayNoticeScreenshots*' --rerun -Pzoonk.shots=<folder>`.
 */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class TodayNoticeScreenshots {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    private val folder = System.getProperty("zoonk.shots").orEmpty()

    @Before
    fun onlyOnDemand() = assumeTrue("Pass -Pzoonk.shots=<folder> to write them", folder.isNotEmpty())

    @Test
    @Config(qualifiers = "w411dp-h1400dp-xxhdpi")
    fun phone() = capture("phone")

    @Test
    @Config(qualifiers = "w411dp-h1400dp-night-xxhdpi")
    fun phoneDarkMoreContrast() = capture("phone-dark-more-contrast", dark = true, moreContrast = true)

    @Test
    @Config(qualifiers = "w411dp-h2600dp-xxhdpi")
    fun phoneAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        capture("phone-font200")
    }

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-xhdpi")
    fun tablet() = capture("tablet")

    /** The visitor's paperclip says under the box that material needs an account. */
    @Test
    @Config(qualifiers = "w411dp-h1400dp-xxhdpi")
    fun welcomePaperclipAsksForAnAccount() {
        compose.setContent { ZoonkTheme { Surface { Welcome() } } }
        compose.onNodeWithContentDescription(appString(R.string.onboarding_attach_material)).tapForRender()
        compose.waitForIdle()
        write("welcome-sign-up-phone", compose.onRoot().captureRender().asAndroidBitmap())
    }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun uploadAskUnreadable() = captureUploadAskUnreadable("phone-screen")

    @Test
    @Config(qualifiers = "w411dp-h891dp-night-xxhdpi")
    fun uploadAskUnreadableDark() = captureUploadAskUnreadable("phone-dark", dark = true)

    @Test
    @Config(qualifiers = "w411dp-h1600dp-xxhdpi")
    fun uploadAskUnreadableAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        captureUploadAskUnreadable("phone-font200")
    }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun uploadAskUnreadableLine() = captureUploadAskUnreadable("line-phone-screen", layout = SuggestionLayout.Line)

    private fun captureUploadAskUnreadable(
        name: String,
        dark: Boolean = false,
        layout: SuggestionLayout = SuggestionLayout.Panel,
    ) {
        compose.setContent {
            ZoonkTheme(darkTheme = dark) { Surface { ResearchNotices(layout, uploadAskOf(unreadable = "IMG_2041.jpg")) } }
        }
        compose.waitForIdle()
        write("research-upload-unreadable-$name", compose.onRoot().captureRender().asAndroidBitmap())
    }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun uploadAskOpen() {
        compose.setContent { ZoonkTheme { Surface { ResearchNotices(SuggestionLayout.Panel) } } }
        compose.waitForIdle()
        write("research-upload-open-phone-screen", compose.onRoot().captureRender(scenario = "upload-ask").asAndroidBitmap())
    }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun uploadAskAtLimit() {
        compose.setContent { ZoonkTheme { Surface { ResearchNotices(SuggestionLayout.Panel, allowance = uploadAllowance(0)) } } }
        compose.waitForIdle()
        write("research-upload-capped-phone-screen", compose.onRoot().captureRender().asAndroidBitmap())
    }

    /** The ask's box holding a pasted notice: the chip takes the words' place. */
    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun uploadAskWithPaste() {
        compose.setContent { ZoonkTheme { Surface { ResearchNotices(SuggestionLayout.Panel) } } }
        compose.waitForIdle()
        compose.onAllNodes(hasSetTextAction()).onFirst().performTextInput(PASTED_NOTICE)
        compose.waitForIdle()
        write("research-upload-paste-phone-screen", compose.onRoot().captureRender(scenario = "upload-ask-paste").asAndroidBitmap())
    }

    private fun capture(
        name: String,
        dark: Boolean = false,
        moreContrast: Boolean = false,
    ) {
        var index by mutableIntStateOf(0)
        compose.setContent {
            ZoonkTheme(darkTheme = dark, moreContrast = moreContrast) {
                Surface { key(index) { screens[index].second() } }
            }
        }
        screens.indices.forEach { screen ->
            index = screen
            compose.waitForIdle()
            write("${screens[screen].first}-$name", compose.onRoot().captureRender().asAndroidBitmap())
        }
    }

    private fun write(
        name: String,
        bitmap: Bitmap,
    ) {
        val file = File(folder, "$name.png").apply { parentFile?.mkdirs() }
        writeRender(file, bitmap)
        println("Screenshot ${file.path}")
    }

    private val screens: List<Pair<String, @Composable () -> Unit>> =
        listOf(
            "welcome" to { Welcome() },
            "research-notices" to { ResearchNotices(SuggestionLayout.Panel) },
            "research-notices-line" to { ResearchNotices(SuggestionLayout.Line) },
            "language-practice" to {
                val words = LanguageTodayPronunciation(3, listOf("hola", "gracias", "perro"))
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
                    LanguagePracticeNotice(UUID.fromString(GOAL_ID), words, SuggestionLayout.Line, {})
                    LanguagePracticeNotice(UUID.fromString(GOAL_ID), words, SuggestionLayout.Panel, {})
                }
            },
        )

    @Composable
    private fun Welcome() {
        VisitorWelcome(rememberTextFieldState(), rememberAppNavigator(), PaddingValues(), isSending = false, error = null, onSend = {})
    }

    @Composable
    private fun ResearchNotices(
        layout: SuggestionLayout,
        request: TodayUploadRequest = uploadAskOf(),
        allowance: AllowanceResponse? = null,
    ) {
        val store = rememberStore(FakeOnboardingApi())
        Column(Modifier.padding(24.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
            UploadRequestNotice(
                UUID.fromString(GOAL_ID),
                request,
                store,
                visit = 0,
                layout = layout,
                allowance = allowance,
                onCreateAccount = {},
                onSubscribe = {},
            )
            SourceChangeNotice("The 2027 notice moves the exam to March 14 and adds Statistics to what it covers.", layout)
        }
    }

    @Composable
    private fun rememberStore(api: FakeOnboardingApi) =
        remember {
            val session = FakeSession(AuthenticatedSession("ana", "token-a", "local-a"))
            val cache = AppCache(session, CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate))
            OnboardingStore(api, cache, session) { SignInResult.SignedIn }
        }
}

private val PASTED_NOTICE =
    "Physics: kinematics, Newton's laws, energy, momentum, waves and optics. Chemistry: atoms, bonds, stoichiometry.\n".repeat(12)
