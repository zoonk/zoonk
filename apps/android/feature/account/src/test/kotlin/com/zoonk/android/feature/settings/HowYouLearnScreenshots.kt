package com.zoonk.android.feature.settings

import androidx.activity.ComponentActivity
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.feature.profile.SayingsStore
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.testing.captureScreenRender
import com.zoonk.android.ui.testing.tapForRender
import com.zoonk.android.ui.testing.writeRender
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.models.HowYouLearn
import com.zoonk.api.models.LearnerSaying
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File
import java.util.UUID
import kotlin.time.Instant

@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class HowYouLearnScreenshots {
    @get:Rule val compose = createAndroidComposeRule<ComponentActivity>()
    private val folder = File(requireNotNull(System.getProperty("zoonk.shots"))).apply { mkdirs() }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phone() = capture("phone")

    @Test
    @Config(qualifiers = "w700dp-h890dp-night-xhdpi")
    fun dark() = capture("dark", true)

    @Test
    @Config(qualifiers = "w1200dp-h890dp-land-xhdpi")
    fun large() {
        RuntimeEnvironment.setFontScale(2f)
        capture("large")
    }

    private fun capture(
        suffix: String,
        dark: Boolean = false,
    ) {
        val app = AppContainer.preview(RuntimeEnvironment.getApplication())
        val cache =
            AppCache(
                FakeSession(AuthenticatedSession("ana", "token", "session")),
                CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate),
            )
        val store = SayingsStore(app.api, cache)
        val mine =
            LearnerSaying(
                Instant.fromEpochMilliseconds(0),
                null,
                UUID.randomUUID(),
                LearnerSaying.Source.SETTINGS,
                "Use examples from astronomy.",
            )
        val goal =
            mine.copy(
                id = UUID.randomUUID(),
                goalId = UUID.randomUUID(),
                source = LearnerSaying.Source.BUDDY,
                text = "Show this screen as a table of inputs and outputs",
            )
        store.sayings.replace(HowYouLearn(emptyList()))
        compose.setContent { ZoonkTheme(darkTheme = dark, moreContrast = dark) { HowYouLearnScreen(app, rememberAppNavigator(), store) } }

        fun picture(name: String) {
            compose.waitForIdle()
            writeRender(File(folder, "$name-$suffix.png"), compose.captureScreenRender().asAndroidBitmap())
        }
        picture("empty")
        compose.onNodeWithText(appString(R.string.profile_questions_add)).tapForRender()
        picture("add")
        compose.onNodeWithText(appString(R.string.settings_cancel)).tapForRender()
        compose.runOnIdle { store.sayings.replace(HowYouLearn(listOf(mine, goal))) }
        picture("saved")
        compose.onNodeWithContentDescription(appString(R.string.memory_fact_options, mine.text)).tapForRender()
        if (suffix == "phone") picture("options")
        compose.onNodeWithText(appString(R.string.memory_edit)).tapForRender()
        picture("edit")
        if (suffix == "phone") {
            compose.onNodeWithText(appString(R.string.settings_cancel)).tapForRender()
            compose.runOnIdle { store.sayings.replace(HowYouLearn(listOf(mine))) }
            picture("removed")
        }
    }
}
