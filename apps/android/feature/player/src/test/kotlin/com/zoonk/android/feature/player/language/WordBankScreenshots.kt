package com.zoonk.android.feature.player.language

import android.app.UiModeManager
import android.graphics.Bitmap
import androidx.activity.ComponentActivity
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.test.isPopup
import androidx.compose.ui.test.junit4.StateRestorationTester
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.unit.LayoutDirection
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.feature.player.LessonPlayerHarness
import com.zoonk.android.feature.player.checkResult
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.player.spokenStep
import com.zoonk.android.feature.player.summaryStep
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.testing.captureRender
import com.zoonk.android.ui.testing.tapForRender
import com.zoonk.android.ui.testing.writeRender
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.junit.runner.RunWith
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File

/**
 * Review screenshots of word banks as the answer grows, one per word placed, written only on demand:
 * `./gradlew :feature:player:testDebugUnitTest --tests '*WordBankScreenshots*' --rerun -Pzoonk.shots=<folder>`.
 */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class WordBankScreenshots {
    @get:Rule
    val rule = createAndroidComposeRule<ComponentActivity>()

    @get:Rule
    val tempFolder = TemporaryFolder()

    private val folder = System.getProperty("zoonk.shots").orEmpty()
    private val harness = LessonPlayerHarness(rule) { tempFolder.newFolder() }

    @Before
    fun onlyOnDemand() = assumeTrue("Pass -Pzoonk.shots=<folder> to write them", folder.isNotEmpty())

    private fun capture(name: String) {
        rule.waitForIdle()
        val bitmap = rule.onRoot().captureRender().asAndroidBitmap()
        writeRender(File(folder, "$name.png"), bitmap)
    }

    private fun choose(
        option: Int,
        name: String,
    ) {
        rule.onNodeWithContentDescription(appString(R.string.player_screen_options)).tapForRender()
        val menu = rule.onNode(isPopup()).captureRender().asAndroidBitmap()
        writeRender(File(folder, "$name.png"), menu)
        rule.onNodeWithText(appString(option)).tapForRender()
    }

    private fun fallback(name: String) {
        val spoken = spokenStep("say", targetText = "Yo veo un gato.", translation = "I see a cat.")
        val heard = listening("hear", "unplayable", tileWords = mapOf("cat." to "cat")).content as StepContent.Language
        val task = spoken.copy(content = (spoken.content as StepContent.SpokenAnswer).copy(listening = heard.exercise))
        val restoration = StateRestorationTester(rule)
        harness.play(listOf(task, summaryStep("end")), restoration = restoration, withSpeech = true, targetLanguage = "es") {
            grade = { _, _ -> checkResult(isCorrect = false, correctAnswer = "I see a cat.") }
        }
        capture("$name-speak")
        choose(R.string.player_cant_talk_now, "$name-speak-menu")
        capture("$name-bank")
        listOf("see", "a", "cat", "I").forEach { word -> rule.onNodeWithText(word).tapForRender() }
        capture("$name-built")
        if (name == "fallback-medium") restoration.emulateSavedInstanceStateRestore()
        if (name == "fallback-phone" || name == "fallback-quiet") {
            choose(R.string.player_cant_listen_now, "$name-listen-menu")
            capture("$name-reading")
            if (name == "fallback-phone") choose(R.string.player_can_listen_now, "$name-reading-menu")
        }
        rule.onNodeWithText(appString(R.string.player_action_check)).tapForRender()
        capture("$name-first")
        rule.onNodeWithText(appString(R.string.player_action_try_again)).tapForRender()
        rule.onNodeWithText(appString(R.string.player_action_check)).tapForRender()
        capture("$name-final")
    }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun fallbackPhone() = fallback("fallback-phone")

    @Test
    @Config(qualifiers = "w360dp-h800dp-xxhdpi")
    fun fallbackQuietMoreContrast() {
        shadowOf(rule.activity.getSystemService(UiModeManager::class.java)).setContrast(1f)
        fallback("fallback-quiet")
    }

    @Test
    @Config(qualifiers = "w411dp-h891dp-night-xxhdpi")
    fun fallbackLarge() {
        RuntimeEnvironment.setFontScale(2f)
        fallback("fallback-large")
    }

    @Test
    @Config(qualifiers = "w700dp-h1000dp-xhdpi")
    fun fallbackMedium() = fallback("fallback-medium")

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-xhdpi")
    fun fallbackSpread() = fallback("fallback-spread")

    private fun build(
        name: String,
        step: LessonStep = longReading("read"),
        words: List<String> = LONG_SENTENCE,
        layoutDirection: LayoutDirection? = null,
        correct: Boolean = true,
    ) {
        harness.play(listOf(step, summaryStep("end")), layoutDirection = layoutDirection) {
            grade = { _, _ -> checkResult(isCorrect = correct) }
        }
        capture("$name-0")
        words.forEachIndexed { index, word ->
            harness.tap(word.lowercase())
            capture("$name-${index + 1}")
        }
        rule.onNodeWithText(appString(R.string.player_action_check)).tapForRender()
        capture("$name-checked")
    }

    @Test
    @Config(qualifiers = "w360dp-h800dp-xxhdpi")
    fun smallPhone() = build("reading-small-phone")

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phone() = build("reading-phone")

    @Test
    @Config(qualifiers = "w411dp-h891dp-night-xxhdpi")
    fun phoneDark() = build("reading-phone-dark")

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneRightToLeft() = build("reading-phone-rtl", layoutDirection = LayoutDirection.Rtl)

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        build("reading-phone-font200")
    }

    @Test
    @Config(qualifiers = "w700dp-h1000dp-xhdpi")
    fun medium() = build("reading-medium")

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-xhdpi")
    fun expanded() = build("reading-expanded")

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneFillBlank() = build("fill-blank-phone", fillBlank("blank"), listOf("pay"))

    @Test
    @Config(qualifiers = "w411dp-h891dp-night-xxhdpi")
    fun phoneFillBlankDark() = build("fill-blank-phone-dark", fillBlank("blank"), listOf("pay"))

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneWrong() = build("reading-phone-wrong", words = LONG_SENTENCE.take(2), correct = false)

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneFillBlankWrong() = build("fill-blank-phone-wrong", fillBlank("blank"), listOf("rent"), correct = false)

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-xhdpi")
    fun expandedWrong() = build("reading-expanded-wrong", words = LONG_SENTENCE.take(2), correct = false)

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-xhdpi")
    fun expandedFillBlank() = build("fill-blank-expanded", fillBlank("blank"), listOf("pay"))

    /** At twice the text size a 900dp window is too narrow for two pages, so it lays out wide in one column. */
    @Test
    @Config(qualifiers = "w900dp-h700dp-land-xhdpi")
    fun wideInOneColumnWrong() {
        RuntimeEnvironment.setFontScale(2f)
        build("fill-blank-wide-wrong", fillBlank("blank"), listOf("rent"), correct = false)
    }
}
