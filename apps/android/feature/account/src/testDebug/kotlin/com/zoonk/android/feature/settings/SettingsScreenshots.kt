package com.zoonk.android.feature.settings

import androidx.activity.ComponentActivity
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Surface
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.unit.dp
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.feature.profile.ProfileQuestionsApi
import com.zoonk.android.feature.profile.ProfileQuestionsStore
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.characters.Buddy
import com.zoonk.android.ui.characters.BuddyCrop
import com.zoonk.android.ui.characters.BuddyLook
import com.zoonk.android.ui.testing.captureRender
import com.zoonk.android.ui.testing.writeRender
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.models.ProfileAnswerInput
import com.zoonk.api.models.ProfileQuestion
import com.zoonk.api.models.ProfileQuestionView
import com.zoonk.api.models.ProfileQuestionViewSaved
import com.zoonk.api.models.ProfileQuestions
import com.zoonk.api.models.SharedCompany
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import org.junit.Assume.assumeTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File
import java.util.UUID

/**
 * The Settings hub with each row's mark and value, and About you with its count. Its review screenshots are written only on
 * demand: `--tests '*SettingsScreenshots*' --rerun -Pzoonk.shots=<folder>`.
 */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class SettingsScreenshots {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    private val folder = System.getProperty("zoonk.shots").orEmpty()

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun hub() = capture("settings-phone") { app, navigator -> SettingsScreen(app, navigator) }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun hubValues() = capture("settings-values") { _, _ -> HubRows(remindersOn = true) }

    @Test
    @Config(qualifiers = "w411dp-h891dp-night-xxhdpi")
    fun hubValuesDark() = capture("settings-values-dark") { _, _ -> HubRows(remindersOn = false) }

    @Test
    @Config(qualifiers = "w360dp-h800dp-xxhdpi", fontScale = 2f)
    fun hubValuesLargeText() = capture("settings-values-large-text") { _, _ -> HubRows(remindersOn = true) }

    @Test
    @Config(qualifiers = "de-w320dp-h1600dp-xhdpi", fontScale = 2f)
    fun hubInGermanAtTwiceTheFontSize() = capture("settings-phone-de-font200") { app, navigator -> SettingsScreen(app, navigator) }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun aboutYou() = capture("settings-about-you-phone") { app, navigator -> AboutYouScreen(app, navigator, aboutYouStore()) }

    @Test
    @Config(qualifiers = "w411dp-h891dp-night-xxhdpi")
    fun aboutYouDark() = capture("settings-about-you-phone-dark") { app, navigator -> AboutYouScreen(app, navigator, aboutYouStore()) }

    @Test
    @Config(qualifiers = "w360dp-h800dp-xxhdpi", fontScale = 2f)
    fun aboutYouLargeText() = capture("about-you-large-text") { app, navigator -> AboutYouScreen(app, navigator, aboutYouStore()) }

    /** The hub's rows with what a signed-in learner's would hold: the buddy, the reminder, About you's count and memory's facts. */
    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun companies() = capture("settings-companies") { _, _ -> SharedCompanyList(COMPANIES) {} }

    @Test
    @Config(qualifiers = "w411dp-h891dp-night-xxhdpi", fontScale = 2f)
    fun companiesDarkLargeText() = capture("settings-companies-dark-font200") { _, _ -> SharedCompanyList(COMPANIES) {} }

    @Composable
    private fun HubRows(remindersOn: Boolean) {
        Surface {
            PageGroup(
                listOf(
                    SettingsPage(
                        "Preferences",
                        AppRoute.Preferences,
                        AppRoute.Settings,
                        R.drawable.ic_tune,
                        value = { Buddy(BuddyLook(), Modifier.size(28.dp), crop = BuddyCrop.Face) },
                    ),
                    SettingsPage("Reminders", AppRoute.Reminders, AppRoute.Settings, R.drawable.ic_notifications, value = {
                        RemindersValue(remindersOn, "19:30")
                    }),
                    SettingsPage("About you", AppRoute.AboutYou, AppRoute.Settings, R.drawable.ic_person, value = { AboutYouValue(4, 11) }),
                    SettingsPage("Memory", AppRoute.Memory, AppRoute.Settings, R.drawable.ic_psychology, value = { MemoryValue(12) }),
                    SettingsPage("Privacy", AppRoute.PrivacySettings, AppRoute.Settings, R.drawable.ic_shield),
                ),
                onOpen = {},
            )
        }
    }

    private fun aboutYouStore(): ProfileQuestionsStore =
        ProfileQuestionsStore(
            object : ProfileQuestionsApi {
                override suspend fun questions(session: AuthenticatedSession) =
                    ProfileQuestions(
                        memoryEnabled = true,
                        questions =
                            ProfileQuestion.entries.filter { it != ProfileQuestion.UNKNOWN_DEFAULT_OPEN_API }.map { id ->
                                val answered = id == ProfileQuestion.WORK || id == ProfileQuestion.WATCH || id == ProfileQuestion.CONDITIONS
                                ProfileQuestionView(
                                    id = id,
                                    options = emptyList(),
                                    saved =
                                        ProfileQuestionViewSaved(
                                            picks = if (id == ProfileQuestion.CONDITIONS) listOf("adhd") else emptyList(),
                                            studies = emptyList(),
                                            text =
                                                when (id) {
                                                    ProfileQuestion.WORK -> "I'm a nurse on night shifts"
                                                    ProfileQuestion.WATCH -> "Grey's Anatomy, nature documentaries and cooking shows"
                                                    else -> ""
                                                },
                                        ),
                                    status =
                                        when {
                                            answered -> ProfileQuestionView.Status.ANSWERED
                                            id == ProfileQuestion.PLAY -> ProfileQuestionView.Status.DECLINED
                                            else -> null
                                        },
                                    version = 1,
                                )
                            },
                    )

                override suspend fun answer(
                    session: AuthenticatedSession,
                    input: ProfileAnswerInput,
                ) = error("not in a render")
            },
            AppCache(
                FakeSession(AuthenticatedSession("account", "token", "local")),
                CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate),
            ),
        )

    private fun capture(
        name: String,
        screen: @Composable (AppContainer, AppNavigator) -> Unit,
    ) {
        assumeTrue("Pass -Pzoonk.shots=<folder> to write them", folder.isNotEmpty())
        compose.setContent {
            val context = LocalContext.current
            val app = remember { AppContainer.preview(context) }
            ZoonkTheme { screen(app, rememberAppNavigator()) }
        }
        compose.waitForIdle()
        val bitmap = compose.onRoot().captureRender().asAndroidBitmap()
        writeRender(File(folder, "$name.png").apply { parentFile?.mkdirs() }, bitmap)
    }
}

private val COMPANIES =
    listOf("Cedar School" to "#166534", "Harbor Kayaks and Outdoor Equipment Cooperative" to "#1d4ed8").mapIndexed { index, (name, color) ->
        SharedCompany(color, UUID.fromString("00000000-0000-4000-8000-0000000000a$index"), name, null)
    }
