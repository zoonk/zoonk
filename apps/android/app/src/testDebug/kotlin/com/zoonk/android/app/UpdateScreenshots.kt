package com.zoonk.android.app

import android.content.res.Configuration
import androidx.activity.ComponentActivity
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalResources
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.unit.Density
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.window.testing.layout.WindowLayoutInfoPublisherRule
import com.zoonk.android.ui.characters.BuddyGlasses
import com.zoonk.android.ui.characters.BuddyKind
import com.zoonk.android.ui.characters.BuddyLook
import com.zoonk.android.ui.components.Belt
import com.zoonk.android.ui.components.CelebrationScope
import com.zoonk.android.ui.scaffold.unfoldBook
import com.zoonk.android.ui.testing.captureRender
import com.zoonk.android.ui.testing.writeRender
import com.zoonk.android.ui.theme.ZoonkTheme
import org.junit.Assume.assumeTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File
import java.util.Locale

@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class UpdateScreenshots {
    @get:Rule(order = 0)
    val folds = WindowLayoutInfoPublisherRule()

    @get:Rule(order = 1)
    val compose = createAndroidComposeRule<ComponentActivity>()

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phone() = capture("phone-light")

    @Test
    @Config(qualifiers = "w411dp-h891dp-night-xxhdpi")
    fun phoneDark() = capture("phone-dark")

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneLargestText() = capture("phone-font200", fontScale = 2f)

    @Test
    @Config(qualifiers = "w360dp-h640dp-xxhdpi")
    fun smallPhone() = capture("small-phone")

    @Test
    @Config(qualifiers = "w360dp-h640dp-xxhdpi")
    fun smallPhoneLargestText() = capture("small-phone-font200", fontScale = 2f)

    @Test
    @Config(qualifiers = "w891dp-h411dp-land-xxhdpi")
    fun phoneOnItsSide() = capture("phone-landscape")

    @Test
    @Config(qualifiers = "w640dp-h360dp-land-xxhdpi")
    fun phoneOnItsSideLargestText() = capture("phone-landscape-font200", fontScale = 2f)

    @Test
    @Config(qualifiers = "w411dp-h400dp-xxhdpi")
    fun halfThePhone() = capture("split-half")

    @Test
    @Config(qualifiers = "w800dp-h1280dp-xhdpi")
    fun tablet() = capture("tablet-light")

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-night-xhdpi")
    fun tabletOnItsSide() = capture("tablet-landscape-dark")

    @Test
    @Config(qualifiers = "w800dp-h1280dp-xhdpi")
    fun tabletLargestText() = capture("tablet-font200", fontScale = 2f)

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-xhdpi")
    fun tabletOnItsSideLargestText() = capture("tablet-landscape-font200", fontScale = 2f)

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun noodle() = capture("buddy-noodle", BuddyLook(BuddyKind.Noodle, BuddyGlasses.Star, Belt.Green))

    @Test
    @Config(qualifiers = "w411dp-h891dp-night-xxhdpi")
    fun beepDark() = capture("buddy-beep-dark", BuddyLook(BuddyKind.Beep, BuddyGlasses.CatEye, Belt.Blue))

    @Test
    @Config(qualifiers = "w841dp-h701dp-xxhdpi")
    fun openBook() = capture("fold-open", BuddyLook(BuddyKind.Otto, BuddyGlasses.Round, Belt.Purple), isBook = true)

    /** Every language's headline and button, at the default and the largest text size. */
    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun everyLanguage() {
        val folder = shots()
        var shown by mutableStateOf("en" to 1f)
        compose.setContent {
            val (language, fontScale) = shown
            val configuration =
                Configuration(LocalConfiguration.current).apply {
                    setLocale(Locale.forLanguageTag(language))
                    this.fontScale = fontScale
                }
            val context = LocalContext.current.createConfigurationContext(configuration)
            CompositionLocalProvider(
                LocalConfiguration provides configuration,
                LocalResources provides context.resources,
                LocalDensity provides Density(context),
            ) {
                ZoonkTheme { CelebrationScope(play = false) { UpdateScreen(BuddyLook(), onUpdate = {}) } }
            }
        }

        for (language in listOf("en", "de", "es", "fr", "it", "ja", "ko", "pl", "pt", "tr")) {
            for (fontScale in listOf(1f, 2f)) {
                shown = language to fontScale
                compose.waitForIdle()
                writeRender(File(folder, "language-$language-$fontScale.png"), compose.onRoot().captureRender().asAndroidBitmap())
            }
        }
    }

    private fun shots(): String {
        val folder = System.getProperty("zoonk.shots").orEmpty()
        assumeTrue("Pass -Pzoonk.shots=<folder> to write them", folder.isNotEmpty())
        return folder
    }

    private fun capture(
        name: String,
        buddy: BuddyLook = BuddyLook(),
        fontScale: Float = 1f,
        isBook: Boolean = false,
    ) {
        val folder = shots()
        RuntimeEnvironment.setFontScale(fontScale)
        compose.setContent { ZoonkTheme { CelebrationScope(play = false) { UpdateScreen(buddy, onUpdate = {}) } } }
        if (isBook) compose.unfoldBook(folds)
        writeRender(File(folder, "$name.png"), compose.onRoot().captureRender().asAndroidBitmap())
    }
}
