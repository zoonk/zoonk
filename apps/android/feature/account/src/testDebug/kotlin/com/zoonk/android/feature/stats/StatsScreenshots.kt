package com.zoonk.android.feature.stats

import android.graphics.Bitmap
import androidx.activity.ComponentActivity
import androidx.compose.material3.Surface
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onFirst
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performSemanticsAction
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.window.testing.layout.WindowLayoutInfoPublisherRule
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.navigation.StatsPage
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.format.DateStyle
import com.zoonk.android.ui.format.formatDate
import com.zoonk.android.ui.format.weekdayNames
import com.zoonk.android.ui.scaffold.unfoldBook
import com.zoonk.android.ui.testing.appLocale
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.testing.captureRender
import com.zoonk.android.ui.testing.tapForRender
import com.zoonk.android.ui.testing.writeRender
import com.zoonk.android.ui.theme.ZoonkTheme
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
import java.time.DayOfWeek
import java.time.LocalDate

/** A tooltip per place it can sit: under a top-row day, over a bottom-row one, and over each kind of column. */
private val INSPECTED
    get() =
        mapOf(
            StatsPage.Activity to listOf("top-row-day" to day(25), "bottom-row-day" to day(17)),
            StatsPage.Energy to listOf("day" to day(21)),
            StatsPage.Patterns to
                listOf(
                    "best-day" to "${weekday(DayOfWeek.TUESDAY)}, ",
                    "too-few-answers" to weekday(DayOfWeek.FRIDAY),
                    "no-answers" to weekday(DayOfWeek.SATURDAY),
                    "best-time" to "${appString(R.string.stats_best_time)}, ${appString(R.string.stats_morning)}",
                ),
        )

/** Review screenshots of every stats page, written only on demand: `--tests '*StatsScreenshots*' --rerun -Pzoonk.shots=<folder>`. */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class StatsScreenshots {
    @get:Rule(order = 0)
    val folds = WindowLayoutInfoPublisherRule()

    @get:Rule(order = 1)
    val compose = createAndroidComposeRule<ComponentActivity>()

    private val folder = System.getProperty("zoonk.shots").orEmpty()

    @Before
    fun onlyOnDemand() = assumeTrue("Pass -Pzoonk.shots=<folder> to write them", folder.isNotEmpty())

    @Test
    @Config(qualifiers = "w411dp-h1800dp-xxhdpi")
    fun phone() = captureAll("stats-phone")

    @Test
    @Config(qualifiers = "w411dp-h1800dp-night-xxhdpi")
    fun phoneDarkMoreContrast() = captureAll("stats-phone-dark-contrast", dark = true, moreContrast = true)

    @Test
    @Config(qualifiers = "w411dp-h2600dp-xxhdpi")
    fun phoneAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        captureAll("stats-phone-font200")
    }

    @Test
    @Config(qualifiers = "w411dp-h2000dp-xxhdpi")
    fun patternsAtOneAndAHalfTheFontSize() {
        RuntimeEnvironment.setFontScale(1.5f)
        captureAll("stats-phone-font150", pages = listOf(StatsPage.Patterns))
    }

    @Test
    @Config(qualifiers = "w411dp-h1800dp-xxhdpi")
    fun anEvenWeek() =
        captureAll(
            "stats-phone-even",
            pages = listOf(StatsPage.Overview, StatsPage.Patterns),
            dayVerdict = """{"kind":"even","points":4}""",
        )

    @Test
    @Config(qualifiers = "w411dp-h1800dp-xxhdpi")
    fun beforeTheFirstLesson() = captureAll("stats-phone-new", pages = listOf(StatsPage.Overview), studied = false)

    @Test
    @Config(qualifiers = "w700dp-h1400dp-xhdpi")
    fun medium() = captureAll("stats-medium")

    @Test
    @Config(qualifiers = "w852dp-h883dp-xhdpi")
    fun openBook() = captureAll("stats-book", open = true)

    @Test
    @Config(qualifiers = "w1280dp-h1200dp-xhdpi")
    fun tablet() = captureAll("stats-tablet")

    private fun captureAll(
        prefix: String,
        dark: Boolean = false,
        moreContrast: Boolean = false,
        open: Boolean = false,
        pages: List<StatsPage> = StatsPage.entries,
        dayVerdict: String? = null,
        studied: Boolean = true,
    ) {
        var shown by mutableIntStateOf(0)

        compose.setContent {
            ZoonkTheme(darkTheme = dark, moreContrast = moreContrast) {
                Surface {
                    val context = LocalContext.current
                    val app = remember { AppContainer.preview(context) }
                    val session = remember { FakeSession(AuthenticatedSession("account", "token", "local")) }
                    val stats =
                        remember {
                            StatsStore(
                                dayVerdict?.let { FakeStatsApi(studied, dayVerdict = it) } ?: FakeStatsApi(studied),
                                AppCache(
                                    session,
                                    CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate),
                                ),
                            )
                        }
                    StatsScreen(StatsPage.entries[shown], app, rememberAppNavigator(), stats)
                }
            }
        }

        if (open) compose.unfoldBook(folds)

        pages.forEach { page ->
            val name = "$prefix-${page.name.lowercase()}"
            shown = page.ordinal
            capture(name)

            INSPECTED[page].orEmpty().forEach { (state, point) ->
                compose
                    .onAllNodes(
                        SemanticsMatcher("chart point $point") { node ->
                            node.config.getOrNull(SemanticsProperties.ContentDescription).orEmpty().any {
                                it.replace('\u00a0', ' ').replace('\u202f', ' ').contains(point)
                            }
                        },
                    ).onFirst()
                    .tapForRender()
                capture("$name-$state")
            }
        }
    }

    private fun capture(name: String) {
        compose.waitForIdle()
        val bitmap = compose.onRoot().captureRender().asAndroidBitmap()
        val file = File(folder, "$name.png").apply { parentFile?.mkdirs() }
        writeRender(file, bitmap)
    }
}

/** A chart's day as its point names it, in the locale the test runs in. */
private fun day(dayOfMonth: Int): String =
    formatDate(LocalDate.of(2026, 10, dayOfMonth), appLocale(), DateStyle.Day).replace('\u00a0', ' ').replace('\u202f', ' ')

private fun weekday(day: DayOfWeek): String = weekdayNames(appLocale()).full.getValue(day)
