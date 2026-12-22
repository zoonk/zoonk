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
import com.zoonk.android.feature.memory.LiveMemoryApi
import com.zoonk.android.feature.memory.MemoryStore
import com.zoonk.android.feature.profile.LiveProfileQuestionsApi
import com.zoonk.android.feature.profile.ProfileQuestionsStore
import com.zoonk.android.feature.profile.SayingsStore
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.testing.captureScreenRender
import com.zoonk.android.ui.testing.tapForRender
import com.zoonk.android.ui.testing.writeRender
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.models.HowYouLearn
import com.zoonk.api.models.LearnerSaying
import com.zoonk.api.models.Memory
import com.zoonk.api.models.MemoryCategory
import com.zoonk.api.models.MemoryFact
import com.zoonk.api.models.MemorySource
import com.zoonk.api.models.ProfileQuestion
import com.zoonk.api.models.ProfileQuestionView
import com.zoonk.api.models.ProfileQuestionViewSaved
import com.zoonk.api.models.ProfileQuestions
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
import kotlin.time.Instant

/** Review screenshots of Settings › About you, empty, full and with memory off, written only with `-Pzoonk.shots=<folder>`. No goldens. */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class AboutYouScreenshots {
    @get:Rule val compose = createAndroidComposeRule<ComponentActivity>()

    private val folder = System.getProperty("zoonk.shots").orEmpty()

    @Before
    fun onlyOnDemand() = assumeTrue("Pass -Pzoonk.shots=<folder> to write them", folder.isNotEmpty())

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phone() = capture("phone")

    @Test
    @Config(qualifiers = "w411dp-h1700dp-night-xhdpi")
    fun wholePageDark() = capture("whole-dark", dark = true)

    @Test
    @Config(qualifiers = "w411dp-h1700dp-xhdpi")
    fun wholePage() = capture("whole")

    @Test
    @Config(qualifiers = "w411dp-h1700dp-xhdpi")
    fun largeText() {
        RuntimeEnvironment.setFontScale(2f)
        capture("font200")
    }

    private fun questions(answers: Map<ProfileQuestion, String>) =
        ProfileQuestions(
            memoryEnabled = true,
            questions =
                ProfileQuestion.entries.filter { it != ProfileQuestion.UNKNOWN_DEFAULT_OPEN_API }.map { id ->
                    val text = answers[id].orEmpty()
                    ProfileQuestionView(
                        id = id,
                        options = emptyList(),
                        saved = ProfileQuestionViewSaved(picks = emptyList(), studies = emptyList(), text = text),
                        status = ProfileQuestionView.Status.ANSWERED.takeIf { text.isNotEmpty() },
                        version = 1,
                    )
                },
        )

    private fun saying(text: String) =
        LearnerSaying(SAVED, null, UUID.nameUUIDFromBytes(text.toByteArray()), LearnerSaying.Source.SETTINGS, text)

    private fun fact(
        statement: String,
        category: MemoryCategory,
        source: MemorySource? = MemorySource(null, MemorySource.Kind.CHAT),
    ) = MemoryFact(
        category = category,
        confidence = null,
        createdAt = SAVED,
        expiresAt = null,
        id = UUID.nameUUIDFromBytes(statement.toByteArray()),
        origin = MemoryFact.Origin.SAID,
        sensitive = false,
        source = source,
        statement = statement,
        updatedAt = SAVED,
    )

    private val facts =
        listOf(
            fact("Works as a nurse", MemoryCategory.BACKGROUND, MemorySource("work", MemorySource.Kind.PROFILE)),
            fact("Likes short lessons", MemoryCategory.PREFERENCES),
            fact("Works night shifts, free in the mornings", MemoryCategory.ROUTINE),
            fact("Wants to understand quantum computers", MemoryCategory.GOALS),
            fact("Moving to Porto in March", MemoryCategory.CONTEXT),
        )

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
        val asked = ProfileQuestionsStore(LiveProfileQuestionsApi(app.api), cache)
        val memory = MemoryStore(LiveMemoryApi(app.api), cache)
        val sayings = SayingsStore(app.api, cache)

        fun show(
            answers: Map<ProfileQuestion, String>,
            written: List<LearnerSaying>,
            remembered: Memory,
        ) {
            asked.questions.replace(questions(answers))
            sayings.sayings.replace(HowYouLearn(written))
            memory.memory.replace(remembered)
        }

        fun picture(name: String) {
            compose.waitForIdle()
            val file = File(folder, "about-you-$name-$suffix.png").apply { parentFile?.mkdirs() }
            writeRender(file, compose.captureScreenRender().asAndroidBitmap())
        }

        val answers =
            mapOf(
                ProfileQuestion.WORK to "Nurse",
                ProfileQuestion.TOOLS to "Excel, Notion",
                ProfileQuestion.WATCH to "The Pitt",
                ProfileQuestion.PLAY to "Chess",
            )
        val written = listOf(saying("Explain with football examples"), saying("Show me the whole picture before the details"))

        show(emptyMap(), emptyList(), Memory(enabled = true, facts = emptyList()))
        compose.setContent {
            ZoonkTheme(darkTheme = dark) { AboutYouScreen(app, rememberAppNavigator(), asked, memory, sayings) }
        }
        picture("new")
        compose.onNodeWithText(appString(R.string.profile_questions_row_support)).tapForRender()
        picture("add")
        compose.onNodeWithText(appString(R.string.settings_cancel)).tapForRender()
        compose.runOnIdle { show(answers, written, Memory(enabled = true, facts = facts)) }
        picture("full")
        compose.onNodeWithContentDescription(appString(R.string.memory_fact_options, "Likes short lessons")).tapForRender()
        picture("options")
        compose.onNodeWithText(appString(R.string.memory_edit)).tapForRender()
        picture("edit")
        compose.onNodeWithText(appString(R.string.settings_cancel)).tapForRender()
        compose.runOnIdle { show(answers, written, Memory(enabled = false, facts = facts)) }
        picture("off")
    }
}

private val SAVED = Instant.parse("2026-11-02T10:00:00Z")
