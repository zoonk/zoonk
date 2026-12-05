package com.zoonk.android.feature.pattern

import android.graphics.Bitmap
import androidx.activity.ComponentActivity
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.isDialog
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.unit.LayoutDirection
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.window.testing.layout.WindowLayoutInfoPublisherRule
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.feature.player.SessionSteps
import com.zoonk.android.feature.practice.FailingSessionContinuation
import com.zoonk.android.ui.scaffold.unfoldBook
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.testing.captureRender
import com.zoonk.android.ui.testing.tapForRender
import com.zoonk.android.ui.testing.writeRender
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.models.MistakePattern
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File

/**
 * Review screenshots of a mistake pattern, written only on demand:
 * `./gradlew :feature:practice:testDebugUnitTest --tests '*PatternScreenshots*' --rerun -Pzoonk.shots=<folder>`.
 */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class PatternScreenshots {
    @get:Rule(order = 0)
    val folds = WindowLayoutInfoPublisherRule()

    @get:Rule(order = 1)
    val rule = createAndroidComposeRule<ComponentActivity>()

    private val folder = System.getProperty("zoonk.shots").orEmpty()

    @Before
    fun onlyOnDemand() = assumeTrue("Pass -Pzoonk.shots=<folder> to write them", folder.isNotEmpty())

    private fun show(
        name: String,
        kind: MistakePattern.Kind = MistakePattern.Kind.PATTERN,
        translated: Boolean = true,
        dark: Boolean = false,
        sheet: Boolean = false,
        fold: Boolean = false,
        direction: LayoutDirection = LayoutDirection.Ltr,
        steps: SessionSteps? = null,
        play: () -> Unit = {},
    ) {
        val viewModel = patternViewModel(steps = steps)
        viewModel.begin(pattern(kind, translated = translated))

        rule.setContent {
            ZoonkTheme(darkTheme = dark) {
                CompositionLocalProvider(LocalLayoutDirection provides direction) {
                    val drill by viewModel.state.collectAsStateWithLifecycle()
                    drill?.let { PatternContent(it, viewModel, AppContainer.preview(rule.activity)) }
                }
            }
        }
        play()
        rule.waitForIdle()
        if (fold) rule.unfoldBook(folds)
        val root = if (sheet) rule.onNode(isDialog()) else rule.onRoot()
        val bitmap = root.captureRender().asAndroidBitmap()
        writeRender(File(folder, "pattern-$name.png"), bitmap)
    }

    private fun start() = rule.onNodeWithText(appString(R.string.pattern_practice)).tapForRender()

    private fun answer(option: String) {
        rule.onNodeWithText(option).tapForRender()
        rule.onNodeWithText(appString(R.string.practice_check)).tapForRender()
    }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneIntro() = show("intro-phone")

    @Test
    @Config(qualifiers = "w411dp-h891dp-night-xxhdpi")
    fun phoneIntroDark() = show("intro-phone-dark", dark = true)

    @Test
    @Config(qualifiers = "w411dp-h2400dp-xhdpi")
    fun phoneIntroAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        show("intro-phone-font200")
    }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneQuestion() = show("question-phone") { start() }

    @Test
    @Config(qualifiers = "w411dp-h2400dp-xhdpi")
    fun phoneQuestionAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        show("question-phone-font200") { start() }
    }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneQuestionWithoutTranslation() = show("question-phone-untranslated", translated = false) { start() }

    @Test
    @Config(qualifiers = "w411dp-h2400dp-xhdpi")
    fun phoneLongQuestionAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        show("long-question-phone-font200") {
            start()
            answer("partenza")
            rule.onNodeWithText(appString(R.string.practice_continue)).tapForRender()
        }
    }

    @Test
    @Config(qualifiers = "w411dp-h2400dp-xhdpi")
    fun phoneLongQuestionAtTwiceTheFontSizeWithoutTranslation() {
        RuntimeEnvironment.setFontScale(2f)
        show("long-question-phone-font200-untranslated", translated = false) {
            start()
            answer("partenza")
            rule.onNodeWithText(appString(R.string.practice_continue)).tapForRender()
        }
    }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneWrongAnswerWithoutTranslation() =
        show("wrong-phone-untranslated", translated = false) {
            start()
            answer("salita")
        }

    @Test
    @Config(qualifiers = "w852dp-h883dp-xhdpi")
    fun bookQuestion() =
        show("question-book", fold = true) {
            start()
            answer("salita")
        }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneWrongAnswer() =
        show("wrong-phone") {
            start()
            answer("salita")
        }

    @Test
    @Config(qualifiers = "w411dp-h891dp-night-xxhdpi")
    fun phoneRightAnswerDark() =
        show("right-phone-dark", dark = true) {
            start()
            answer("partenza")
        }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneRuleSheet() =
        show("rule-sheet-phone", sheet = true) {
            start()
            rule.onNodeWithText(appString(R.string.pattern_see_rule)).tapForRender()
        }

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-xhdpi")
    fun tabletQuestion() =
        show("question-tablet") {
            start()
            answer("partenza")
        }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneResult() = show("result-phone", play = ::finish)

    @Test
    @Config(qualifiers = "w852dp-h883dp-xhdpi")
    fun bookIntro() = show("intro-book", fold = true)

    @Test
    @Config(qualifiers = "w707dp-h823dp-xhdpi")
    fun smallBookIntro() = show("intro-small-book", fold = true)

    @Test
    @Config(qualifiers = "w852dp-h883dp-xhdpi")
    fun bookIntroAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        show("intro-book-font200", fold = true)
    }

    @Test
    @Config(qualifiers = "w852dp-h883dp-xhdpi")
    fun bookIntroRightToLeft() = show("intro-book-rtl", fold = true, direction = LayoutDirection.Rtl)

    @Test
    @Config(qualifiers = "w852dp-h883dp-night-xhdpi")
    fun bookIntroDark() = show("intro-book-dark", dark = true, fold = true)

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-xhdpi")
    fun tabletIntro() = show("intro-tablet")

    @Test
    @Config(qualifiers = "w700dp-h840dp-xhdpi")
    fun mediumIntro() = show("intro-medium")

    @Test
    @Config(qualifiers = "w852dp-h883dp-xhdpi")
    fun bookTypos() = show("typos-book", kind = MistakePattern.Kind.TYPOS, fold = true)

    @Test
    @Config(qualifiers = "w707dp-h823dp-xhdpi")
    fun smallBookTypos() = show("typos-small-book", kind = MistakePattern.Kind.TYPOS, fold = true)

    @Test
    @Config(qualifiers = "w852dp-h883dp-xhdpi")
    fun bookResult() = show("result-book", fold = true, play = ::finish)

    @Test
    @Config(qualifiers = "w707dp-h823dp-xhdpi")
    fun smallBookResult() = show("result-small-book", fold = true, play = ::finish)

    @Test
    @Config(qualifiers = "w852dp-h883dp-xhdpi")
    fun bookResultAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        show("result-book-font200", fold = true, play = ::finish)
    }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneResultContinueFailed() = resultContinueFailed("result-continue-failed-phone")

    @Test
    @Config(qualifiers = "w852dp-h1030dp-night-xhdpi")
    fun bookResultContinueFailedAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        resultContinueFailed("result-continue-failed-book-font200", fold = true)
    }

    private fun resultContinueFailed(
        name: String,
        fold: Boolean = false,
    ) = show(name, dark = fold, fold = fold, steps = FailingSessionContinuation()) {
        finish()
        rule.onNodeWithText(appString(R.string.practice_continue)).tapForRender()
        rule.onNodeWithText(appString(R.string.player_next_step_failed)).assertIsDisplayed()
    }

    private fun finish() {
        start()
        answer("partenza")
        rule.onNodeWithText(appString(R.string.practice_continue)).tapForRender()
        answer("discesa")
        rule.onNodeWithText(appString(R.string.pattern_see_how_it_went)).tapForRender()
    }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneTypos() = show("typos-phone", kind = MistakePattern.Kind.TYPOS)
}
