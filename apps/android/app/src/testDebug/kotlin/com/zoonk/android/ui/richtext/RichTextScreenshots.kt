package com.zoonk.android.ui.richtext

import androidx.compose.ui.test.onRoot
import com.zoonk.android.ui.testing.ReviewScreenshots
import com.zoonk.android.ui.testing.captureRender
import com.zoonk.android.ui.theme.ZoonkTheme
import org.junit.Test
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config

/** The rich text gallery, in `:app`. */
class RichTextScreenshots : ReviewScreenshots() {
    @Test
    @Config(qualifiers = "w411dp-h4200dp-xxhdpi")
    fun phoneLight() = capture("richtext-phone-light", dark = false)

    @Test
    @Config(qualifiers = "w411dp-h4200dp-night-xxhdpi")
    fun phoneDark() = capture("richtext-phone-dark", dark = true)

    @Test
    @Config(qualifiers = "w411dp-h4200dp-xxhdpi")
    fun phoneLightMoreContrast() = capture("richtext-phone-light-more-contrast", dark = false, moreContrast = true)

    @Test
    @Config(qualifiers = "w411dp-h4200dp-night-xxhdpi")
    fun phoneDarkMoreContrast() = capture("richtext-phone-dark-more-contrast", dark = true, moreContrast = true)

    @Test
    @Config(qualifiers = "w411dp-h7600dp-xxhdpi")
    fun phoneAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        capture("richtext-phone-font200", dark = false)
    }

    @Test
    @Config(qualifiers = "w840dp-h2400dp-xhdpi")
    fun tablet() = capture("richtext-tablet", dark = false)

    private fun capture(
        name: String,
        dark: Boolean,
        moreContrast: Boolean = false,
    ) {
        compose.setContent {
            ZoonkTheme(darkTheme = dark, moreContrast = moreContrast) {
                RichTextGallery()
            }
        }

        write(name, compose.onRoot().captureRender())
    }
}
