package com.zoonk.android.feature.session

import android.graphics.Bitmap
import androidx.activity.ComponentActivity
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.unit.LayoutDirection
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.window.testing.layout.WindowLayoutInfoPublisherRule
import com.zoonk.android.ui.characters.BuddyLook
import com.zoonk.android.ui.components.CelebrationScope
import com.zoonk.android.ui.scaffold.unfoldBook
import com.zoonk.android.ui.testing.captureRender
import com.zoonk.android.ui.testing.tapForRender
import com.zoonk.android.ui.testing.writeRender
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.models.StudySessionSummary
import com.zoonk.api.models.TodayGoal
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File

/** Review screenshots of the session summary, on demand: `-Pzoonk.shots=<folder>`. */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class SessionSummaryScreenshots {
    @get:Rule(order = 0)
    val folds = WindowLayoutInfoPublisherRule()

    @get:Rule(order = 1)
    val compose = createAndroidComposeRule<ComponentActivity>()

    private val folder = System.getProperty("zoonk.shots").orEmpty()

    @Before
    fun onlyOnDemand() = assumeTrue("Pass -Pzoonk.shots=<folder> to write them", folder.isNotEmpty())

    @Test
    @Config(qualifiers = "w411dp-h900dp-xxhdpi")
    fun phone() = capture("phone")

    @Test
    @Config(qualifiers = "w411dp-h900dp-night-xxhdpi")
    fun phoneDark() = capture("phone-dark")

    @Test
    @Config(qualifiers = "w1000dp-h800dp-xhdpi")
    fun wide() = capture("wide")

    @Test
    @Config(qualifiers = "w700dp-h900dp-xhdpi")
    fun medium() = capture("medium")

    @Test
    @Config(qualifiers = "w411dp-h900dp-xxhdpi", fontScale = 2f)
    fun phoneLargeText() = capture("phone-large-text")

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-xhdpi")
    fun tablet() = capture("tablet")

    @Test
    @Config(qualifiers = "w852dp-h883dp-xhdpi")
    fun book() = capture("book", fold = true)

    @Test
    @Config(qualifiers = "w852dp-h883dp-night-xhdpi")
    fun bookDarkMoreContrast() = capture("book-dark-more-contrast", fold = true, moreContrast = true)

    @Test
    @Config(qualifiers = "w852dp-h883dp-xhdpi")
    fun bookRightToLeft() = capture("book-rtl", fold = true, layoutDirection = LayoutDirection.Rtl)

    @Test
    @Config(qualifiers = "w852dp-h883dp-xhdpi")
    fun bookAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        capture("book-font200", fold = true)
    }

    @Test
    @Config(qualifiers = "w707dp-h823dp-xhdpi")
    fun smallBook() = capture("small-book", fold = true)

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun mockEve() {
        val summary =
            earned.copy(
                accuracy = 22.0 / 31,
                belt = null,
                bestStreak = 3,
                brainPower = 200,
                extraTime = earned.extraTime.copy(maps = 8),
                questions = 31,
                minutes = 0,
                correct = 22,
                fullMeal = false,
                mistakesSaved = 0,
                missions = emptyList(),
                netScore = null,
                skillsMoved = emptyList(),
                tomorrow = null,
            )
        compose.setContent {
            ZoonkTheme {
                SessionSummary(
                    summary = summary,
                    facts = SummaryFacts(stopped = false, goalKind = TodayGoal.Kind.EXAM, bonus = 0, guest = false),
                    buddy = BuddyLook(),
                    buddyName = "Zu",
                    busy = null,
                    failed = null,
                    actions = SummaryActions({}, {}, {}, {}, {}),
                )
            }
        }
        val name = "summary-mock-eve"
        write(name, compose.onRoot().captureRender(scenario = name).asAndroidBitmap())
    }

    private fun capture(
        name: String,
        fold: Boolean = false,
        moreContrast: Boolean = false,
        layoutDirection: LayoutDirection = LayoutDirection.Ltr,
    ) {
        val states = listOf("done" to (earned to false), "stopped" to (stopped to true))
        var index by mutableIntStateOf(0)
        compose.setContent {
            ZoonkTheme(darkTheme = name.contains("dark"), moreContrast = moreContrast) {
                CompositionLocalProvider(LocalLayoutDirection provides layoutDirection) {
                    CelebrationScope(play = false) {
                        key(index) {
                            val (summary, isStopped) = states[index].second
                            SessionSummary(
                                summary = summary,
                                facts = SummaryFacts(stopped = isStopped, goalKind = TodayGoal.Kind.EXAM, bonus = 50, guest = isStopped),
                                buddy = BuddyLook(),
                                buddyName = "Zu",
                                busy = null,
                                failed = null,
                                actions = SummaryActions({}, {}, {}, {}, {}),
                            )
                        }
                    }
                }
            }
        }

        if (fold) compose.unfoldBook(folds)
        states.indices.forEach { state ->
            index = state
            compose.waitForIdle()
            write("session-summary-${states[state].first}-$name", compose.onRoot().captureRender().asAndroidBitmap())
        }
        index = 0
        compose.waitForIdle()
        if (compose.onAllNodes(hasText("Continue")).fetchSemanticsNodes().isNotEmpty()) {
            compose.onNodeWithText("Continue").tapForRender()
            compose.waitForIdle()
            write("session-summary-rewards-$name", compose.onRoot().captureRender().asAndroidBitmap())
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

    private companion object {
        val yellow =
            JsonObject(
                mapOf(
                    "bpPerLevel" to 100.toJson(),
                    "bpToNextLevel" to 40.toJson(),
                    "color" to "yellow".toJson(),
                    "isMaxLevel" to false.toJson(),
                    "level" to 4.toJson(),
                    "progressInLevel" to 60.toJson(),
                ),
            )

        fun mission() =
            JsonObject(
                mapOf(
                    "done" to 1.toJson(),
                    "kind" to "review".toJson(),
                    "status" to "done".toJson(),
                    "total" to 1.toJson(),
                ),
            )

        fun move(
            name: String,
            from: String,
            to: String,
        ) = JsonObject(
            mapOf(
                "from" to from.toJson(),
                "name" to name.toJson(),
                "skillId" to "5f0c1f7e-0d3a-4c55-9d1e-6f1b0a3c2d0${name.length % 10}".toJson(),
                "to" to to.toJson(),
            ),
        )

        val earned: StudySessionSummary =
            decodeFixture(
                "study-session-summary",
                "belt" to
                    JsonObject(
                        mapOf("after" to yellow, "before" to yellow, "colorChanged" to false.toJson(), "stripesGained" to 1.toJson()),
                    ),
                "bestStreak" to 6,
                "comesBack" to JsonArray(listOf(JsonObject(mapOf("date" to "2026-11-02".toJson(), "skills" to 3.toJson())))),
                "extraTime" to
                    JsonObject(
                        mapOf(
                            "available" to true.toJson(),
                            "lessons" to JsonArray(emptyList()),
                            "minutes" to 10.toJson(),
                            "reason" to null.toJson(),
                        ),
                    ),
                "fullMeal" to true,
                "missions" to JsonArray(listOf(mission(), mission(), mission())),
                "mistakesSaved" to 2,
                "netScore" to 6,
                "preparation" to JsonObject(mapOf("after" to 0.42.toJson(), "before" to 0.38.toJson())),
                "skillsMoved" to JsonArray(listOf(move("Fractions", "learning", "solid"), move("Ratios", "new", "learning"))),
                "tomorrow" to JsonObject(mapOf("title" to "Proportions and scale".toJson())),
            )

        val stopped: StudySessionSummary =
            decodeFixture("study-session-summary", "finished" to false, "minutes" to 7, "mistakesSaved" to 1, "status" to "active")
    }
}
