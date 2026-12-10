package com.zoonk.android.feature.language

import android.graphics.Bitmap
import androidx.activity.ComponentActivity
import androidx.compose.material3.Surface
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.test.hasAnyDescendant
import androidx.compose.ui.test.hasScrollAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performScrollToNode
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.window.layout.FoldingFeature
import androidx.window.testing.layout.FoldingFeature
import androidx.window.testing.layout.TestWindowLayoutInfo
import androidx.window.testing.layout.WindowLayoutInfoPublisherRule
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.feature.conversation.CallStart
import com.zoonk.android.feature.conversation.callStarter
import com.zoonk.android.feature.player.model.grammarTip
import com.zoonk.android.feature.tutor.TutorAskButton
import com.zoonk.android.feature.tutor.TutorScope
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.testing.captureRender
import com.zoonk.android.ui.testing.tapForRender
import com.zoonk.android.ui.testing.writeRender
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.models.LanguageUnit
import com.zoonk.api.models.LanguageUnitGrammarTipsInner
import com.zoonk.api.models.LanguageUnitGrammarTipsInnerTip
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

/** Review screenshots of a language unit's page: `-Pzoonk.shots=<folder>`. */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class LanguageUnitScreenshots {
    @get:Rule(order = 0)
    val folds = WindowLayoutInfoPublisherRule()

    @get:Rule(order = 1)
    val compose = createAndroidComposeRule<ComponentActivity>()

    private val folder = System.getProperty("zoonk.shots").orEmpty()

    @Before
    fun onlyOnDemand() = assumeTrue("Pass -Pzoonk.shots=<folder>", folder.isNotEmpty())

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phone() = walk("phone")

    @Test
    @Config(qualifiers = "w411dp-h891dp-night-xxhdpi")
    fun phoneDark() = walk("phone-dark", dark = true)

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneLargeFont() {
        RuntimeEnvironment.setFontScale(2f)
        walk("phone-font200")
    }

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-mdpi")
    fun tablet() = walk("tablet")

    @Test
    @Config(qualifiers = "w851dp-h882dp-xhdpi")
    fun foldOpen() = walk("fold-open")

    @Test
    @Config(qualifiers = "w852dp-h883dp-xhdpi")
    fun book() = walk("book", fold = true)

    @Test
    @Config(qualifiers = "w707dp-h823dp-xhdpi")
    fun smallBook() = walk("small-book", fold = true)

    @Test
    @Config(qualifiers = "w852dp-h883dp-night-xhdpi")
    fun bookDark() = walk("book-dark", dark = true, fold = true)

    @Test
    @Config(qualifiers = "w852dp-h883dp-xhdpi")
    fun bookLargeFont() {
        RuntimeEnvironment.setFontScale(2f)
        walk("book-font200", fold = true)
    }

    @Test
    @Config(qualifiers = "w700dp-h1000dp-xhdpi")
    fun medium() = walk("medium")

    /**
     * The plan's lessons, then the ones it leaves out folded under them; open once one of those is done. Calls are
     * paused here, so the conversation row says so on one line.
     */
    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun partlyPlanned() {
        var leftOutDone by mutableStateOf(false)
        val actions = UnitActions(open = {}, start = callStarter { CallStart.Started(UUID.randomUUID()) })
        compose.setContent {
            ZoonkTheme {
                Surface {
                    key(
                        leftOutDone,
                    ) { UnitPage(partlyPlannedUnit(leftOutDone).withCallsPaused(), upNext = true, actions = actions) }
                }
            }
        }
        shot("unit-partly-planned")
        leftOutDone = true
        scrollTo("Moving in")
        shot("unit-partly-planned-open")
    }

    /** The unit's grammar tips open: written as steps (with a mistake, romanized, Hebrew), and an older one as text. */
    @Test
    @Config(qualifiers = "w411dp-h2400dp-xxhdpi")
    fun grammarTips() = tips("unit-tips-phone")

    @Test
    @Config(qualifiers = "w411dp-h2400dp-night-xxhdpi")
    fun grammarTipsDark() = tips("unit-tips-phone-dark", dark = true)

    @Test
    @Config(qualifiers = "w1280dp-h2000dp-xhdpi")
    fun grammarTipsTablet() = tips("unit-tips-tablet")

    @Test
    @Config(qualifiers = "w411dp-h3600dp-xxhdpi")
    fun grammarTipsLargeFont() {
        RuntimeEnvironment.setFontScale(2f)
        tips("unit-tips-phone-font200")
    }

    private fun tips(
        name: String,
        dark: Boolean = false,
    ) {
        val actions = UnitActions(open = {}, start = callStarter { CallStart.Started(UUID.randomUUID()) })
        val unit = languageUnit()
        val written =
            listOf("english", "chinese", "hebrew").map { grammarTip(it) }.map {
                LanguageUnitGrammarTipsInner(
                    text = it.tip.steps.joinToString(" ") { step -> step.text },
                    title = it.title,
                    tip = LanguageUnitGrammarTipsInnerTip(it.tip.language, it.tip.steps),
                )
            }
        compose.setContent {
            ZoonkTheme(darkTheme = dark) {
                Surface { UnitPage(unit.copy(grammarTips = written + unit.grammarTips), upNext = true, actions = actions) }
            }
        }
        val row = appString(R.string.language_unit_grammar_tips)
        scrollTo(row)
        compose.onNodeWithText(row).tapForRender()
        scrollTo(unit.grammarTips.last().title)
        shot(name)
    }

    private fun walk(
        name: String,
        dark: Boolean = false,
        fold: Boolean = false,
    ) {
        val actions = UnitActions(open = {}, start = callStarter { CallStart.Started(UUID.randomUUID()) })
        compose.setContent {
            val context = LocalContext.current
            val app = remember { AppContainer.preview(context) }
            val navigator = rememberAppNavigator()
            ZoonkTheme(darkTheme = dark) {
                Surface {
                    UnitPage(
                        languageUnit(),
                        upNext = true,
                        actions = actions,
                        ask = { TutorAskButton(TutorScope.Chapter(UUID.randomUUID().toString()), app, navigator) },
                    )
                }
            }
        }
        if (fold) unfold()
        shot("unit-top-$name")
        listOf(
            R.string.language_unit_mistakes,
            R.string.language_unit_words,
            R.string.language_unit_grammar_tips,
            R.string.language_unit_summary,
        ).map {
            appString(it)
        }.forEach { row ->
            scrollTo(row)
            compose.onNodeWithText(row).tapForRender()
        }
        scrollTo(appString(R.string.language_unit_summary))
        shot("unit-bottom-$name")
    }

    /** Beside the lessons, the aside scrolls on its own; on a phone the page is one list. */
    private fun scrollTo(text: String) {
        val lists = compose.onAllNodes(hasScrollAction()).fetchSemanticsNodes().size
        val list = if (lists == 1) hasScrollAction() else hasScrollAction() and hasAnyDescendant(hasText(text))
        compose.onNode(list).performScrollToNode(hasText(text))
    }

    /** Opens the book flat, telling again what the fold composed, as a device tells every new reader. */
    private fun unfold() =
        repeat(2) {
            compose.waitForIdle()
            folds.overrideWindowLayoutInfo(
                TestWindowLayoutInfo(
                    listOf(
                        FoldingFeature(
                            compose.activity,
                            state = FoldingFeature.State.FLAT,
                            orientation = FoldingFeature.Orientation.VERTICAL,
                        ),
                    ),
                ),
            )
        }

    private fun shot(name: String) {
        compose.waitForIdle()
        val bitmap = compose.onRoot().captureRender().asAndroidBitmap()
        val file = File(folder, "$name.png").apply { parentFile?.mkdirs() }
        writeRender(file, bitmap)
    }
}

private fun LanguageUnit.withCallsPaused() = copy(conversation = conversation.copy(paused = true))
