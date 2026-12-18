package com.zoonk.android.feature.missions

import androidx.activity.ComponentActivity
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Surface
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.test.isDialog
import androidx.compose.ui.test.isRoot
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.unit.dp
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.feature.story.Story
import com.zoonk.android.feature.story.StoryBeat
import com.zoonk.android.ui.characters.BuddyLook
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.testing.captureRender
import com.zoonk.android.ui.testing.tapForRender
import com.zoonk.android.ui.testing.writeRender
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.ApiJson
import com.zoonk.api.models.OnboardingMissions
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File

/**
 * Today's onboarding Missions row, its sheet, its menu and a finished mission's screen, only on demand:
 * `./gradlew :core:ui:testDebugUnitTest --tests '*OnboardingMissionsScreenshots*' --rerun -Pzoonk.shots=<folder>`.
 */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(qualifiers = "w411dp-h891dp-xxhdpi")
class OnboardingMissionsScreenshots {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    private val folder = System.getProperty("zoonk.shots").orEmpty()

    @Before
    fun onlyOnDemand() = assumeTrue("Pass -Pzoonk.shots=<folder> to write them", folder.isNotEmpty())

    @Test
    fun row() {
        compose.setContent { ZoonkTheme { Page { Row(FIRST_STEPS) } } }
        shot("17-today-missions-row", dialog = false)
    }

    @Test
    fun tomorrow() {
        compose.setContent { ZoonkTheme { Page { DailyMissionsTomorrow() } } }
        shot("17-today-daily-missions-tomorrow", dialog = false)
    }

    @Test
    fun sheet() {
        compose.setContent { ZoonkTheme { Page { Sheet(FIRST_STEPS) } } }
        shot("18-missions")
    }

    @Test
    fun languages() {
        compose.setContent { ZoonkTheme { Page { Sheet(missions(firstSteps = "done", nextMission = "languages")) } } }
        shot("19-missions-languages")
    }

    @Test
    fun lockedAndSkipped() {
        val languages =
            mission(
                "languages",
                "open",
                listOf(
                    step("languageGoal", "open"),
                    step("call", "open", blocked = "goal"),
                    step("pronunciation", "skipped"),
                    step("levelTest", "open", blocked = "goal"),
                ),
            )
        val missions: OnboardingMissions =
            ApiJson.decodeFromString("""{"finished":[],"next":{"mission":"languages","step":"languageGoal"},"missions":[$languages]}""")
        compose.setContent { ZoonkTheme { Page { Sheet(missions) } } }
        shot("19b-missions-locked-and-skipped")
    }

    @Test
    fun menu() {
        compose.setContent { ZoonkTheme { Page { Sheet(FIRST_STEPS) } } }
        compose.waitForIdle()
        compose.onNodeWithContentDescription(appString(R.string.missions_more)).tapForRender()
        compose.waitForIdle()
        val roots = compose.onAllNodes(isRoot())
        val count = roots.fetchSemanticsNodes().size
        writeRender(File(folder, "20-missions-menu.png").apply { parentFile?.mkdirs() }, roots[count - 1].captureRender().asAndroidBitmap())
    }

    @Test
    fun missionDone() {
        compose.setContent {
            ZoonkTheme {
                Story(listOf(StoryBeat.MissionDone("done", "firstSteps", 4, "studyTools", 6)), live = false, onClose = {}, navigate = {})
            }
        }
        shot("24-mission-done", dialog = false)
    }

    private fun shot(
        name: String,
        dialog: Boolean = true,
    ) {
        compose.waitForIdle()
        compose.mainClock.advanceTimeBy(2_000)
        val node = if (dialog) compose.onNode(isDialog()) else compose.onNode(isRoot())
        writeRender(File(folder, "$name.png").apply { parentFile?.mkdirs() }, node.captureRender().asAndroidBitmap())
    }

    @Composable
    private fun Page(content: @Composable () -> Unit) {
        Surface(Modifier.fillMaxSize()) { Column(Modifier.padding(16.dp)) { content() } }
    }

    @Composable
    private fun Row(missions: OnboardingMissions) {
        OnboardingMissionsRow(missions, BuddyLook(), "Zu", ACTIONS, Modifier.bleed(LIST_ITEM_INSET))
    }

    @Composable
    private fun Sheet(missions: OnboardingMissions) {
        OnboardingMissionsSheet(missions, "Zu", ACTIONS, onDismiss = {})
    }

    private companion object {
        val ACTIONS = OnboardingMissionActions(open = {}, skip = {}, restore = {}, busy = false)

        val FIRST_STEPS = missions(firstSteps = "open", nextMission = "firstSteps")

        fun step(
            key: String,
            state: String,
            blocked: String? = null,
        ): String {
            val opens = if (state == "open" && blocked == null) ""","opens":{"kind":"aboutYou"}""" else ""
            val why = blocked?.let { ""","blockedBy":"$it"""" } ?: ""
            return """{"key":"$key","state":"$state"$why$opens}"""
        }

        fun mission(
            key: String,
            state: String,
            steps: List<String>,
        ): String {
            val done = steps.count { it.contains("\"done\"") }
            return """{"key":"$key","state":"$state","done":$done,"total":${steps.size},"steps":[${steps.joinToString(",")}]}"""
        }

        fun missions(
            firstSteps: String,
            nextMission: String?,
        ): OnboardingMissions {
            val first =
                if (firstSteps == "done") {
                    mission("firstSteps", "done", listOf("goal", "personalize", "lesson", "plan").map { step(it, "done") })
                } else {
                    mission(
                        "firstSteps",
                        "open",
                        listOf(step("goal", "done"), step("personalize", "open"), step("lesson", "done"), step("plan", "done")),
                    )
                }
            val list =
                listOf(
                    first,
                    mission(
                        "studyTools",
                        "open",
                        listOf("askBuddy", "explain", "mindMap", "saveLesson", "upload", "editPlan").map { step(it, "open") },
                    ),
                    mission("practice", "open", listOf("pathPractice", "review", "mistakes", "challenge").map { step(it, "open") }),
                    mission(
                        "courses",
                        "open",
                        listOf(step("courseGoal", "done"), step("placement", "open"), step("chapterTest", "open")),
                    ),
                    mission(
                        "languages",
                        "open",
                        listOf(
                            step("languageGoal", "done"),
                            step("call", "open"),
                            step("levelTest", "open"),
                            step("pronunciation", "open", blocked = "notYet"),
                        ),
                    ),
                    mission("exams", "open", listOf("examGoal", "focus", "mock", "essay").map { step(it, "open") }),
                )
            val next =
                when (nextMission) {
                    "firstSteps" -> """{"mission":"firstSteps","step":"personalize"}"""
                    "languages" -> """{"mission":"languages","step":"call"}"""
                    else -> "null"
                }
            return ApiJson.decodeFromString("""{"finished":[],"next":$next,"missions":[${list.joinToString(",")}]}""")
        }
    }
}
