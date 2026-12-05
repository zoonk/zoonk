package com.zoonk.android.feature.session

import android.graphics.Bitmap
import androidx.activity.ComponentActivity
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.unit.LayoutDirection
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.testing.captureRender
import com.zoonk.android.ui.testing.tapForRender
import com.zoonk.android.ui.testing.writeRender
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.models.StudyBlock
import com.zoonk.api.models.StudySession
import com.zoonk.api.models.StudySessionSummary
import com.zoonk.api.models.StudyWeekDay
import com.zoonk.api.models.TodayGoal
import kotlinx.datetime.LocalDate
import kotlinx.datetime.plus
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

/** Review screenshots of the day's end and of "Done for now", on demand: `-Pzoonk.shots=<folder>`. */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class SessionSummaryScreenshots {
    @get:Rule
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
    @Config(qualifiers = "w411dp-h640dp-xxhdpi")
    fun shortPhone() = capture("short-phone")

    @Test
    @Config(qualifiers = "w411dp-h900dp-xxhdpi")
    fun phoneLargeText() {
        RuntimeEnvironment.setFontScale(2f)
        capture("phone-font200")
    }

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-xhdpi")
    fun tablet() = capture("tablet")

    @Test
    @Config(qualifiers = "w411dp-h900dp-xxhdpi")
    fun phoneRightToLeft() = capture("phone-rtl", LayoutDirection.Rtl)

    @Test
    @Config(qualifiers = "w411dp-h900dp-xxhdpi")
    fun stopped() {
        compose.setContent {
            ZoonkTheme {
                DayStopped(summary = halfDay, day = day, keepGoing = {}, busy = false, failed = false, finish = {})
            }
        }
        write("day-stopped-phone", compose.onRoot().captureRender().asAndroidBitmap())
    }

    private fun capture(
        name: String,
        layoutDirection: LayoutDirection = LayoutDirection.Ltr,
    ) {
        compose.setContent {
            ZoonkTheme(darkTheme = name.contains("dark")) {
                CompositionLocalProvider(LocalLayoutDirection provides layoutDirection) {
                    DayEnd(
                        summary = earned,
                        facts = SummaryFacts(TodayGoal.Kind.EXAM, guest = true, localDate = TODAY, week = week),
                        firstVisit = false,
                        actions = SummaryActions({}, {}, {}),
                        reminder = null,
                    )
                }
            }
        }

        var screen = 1
        while (true) {
            compose.waitForIdle()
            write("day-end-$screen-$name", compose.onRoot().captureRender().asAndroidBitmap())
            if (compose.onAllNodes(hasText(appString(R.string.steps_continue))).fetchSemanticsNodes().isEmpty()) break
            compose.onNodeWithText(appString(R.string.steps_continue)).tapForRender()
            screen++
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
        val TODAY = LocalDate(2026, 10, 28)
        private val MONDAY = LocalDate(2026, 10, 26)

        val week =
            (0 until 7).map { offset ->
                val date = MONDAY.plus(offset, kotlinx.datetime.DateTimeUnit.DAY)
                val past = date < TODAY
                StudyWeekDay(
                    completed = if (past || date == TODAY) 4 else 0,
                    date = date,
                    goalMinutes = 20.0,
                    hitGoal = past || date == TODAY,
                    isToday = date == TODAY,
                    kind = if (offset == 5) StudyWeekDay.Kind.REST else StudyWeekDay.Kind.STUDY,
                    minutes = if (past || date == TODAY) 21 else 0,
                    studied = past || date == TODAY,
                    total = 4,
                )
            }

        val earned: StudySessionSummary =
            decodeFixture(
                "study-session-summary",
                "brainPower" to 240,
                "minutes" to 21,
                "mistakesSaved" to 2,
                "preparation" to JsonObject(mapOf("after" to 0.42.toJson(), "before" to 0.38.toJson())),
                "tomorrow" to JsonObject(mapOf("title" to "Proportions and scale".toJson())),
            )

        val halfDay: StudySessionSummary =
            decodeFixture("study-session-summary", "brainPower" to 90, "finished" to false, "minutes" to 9, "status" to "active")

        val day =
            decodeFixture<StudySession>(
                "study-session",
                "blocks" to
                    studyBlocks(
                        StudyBlock.Kind.REVIEW to StudyBlock.Status.COMPLETED,
                        StudyBlock.Kind.LEARN to StudyBlock.Status.COMPLETED,
                        StudyBlock.Kind.LEARN to StudyBlock.Status.PENDING,
                        StudyBlock.Kind.PRACTICE to StudyBlock.Status.PENDING,
                    ),
                "nextPosition" to 2,
                "minutes" to
                    JsonObject(
                        mapOf("dailyGoal" to 20.toJson(), "done" to 9.toJson(), "left" to 11.toJson(), "planned" to 20.toJson()),
                    ),
            ).toDayView()
    }
}
