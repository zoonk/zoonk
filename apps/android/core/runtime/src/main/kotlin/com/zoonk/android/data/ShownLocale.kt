package com.zoonk.android.data

import android.annotation.SuppressLint
import android.content.Context
import android.content.res.Configuration
import android.view.ContextThemeWrapper
import java.util.Locale

/** Main's languages, which the apps' translations match. */
val APP_LANGUAGES = setOf("de", "en", "es", "fr", "it", "ja", "ko", "pl", "pt", "tr")

/**
 * The locale of the app's copy: the first of the device's locales in a language Zoonk has, else
 * English in the first one's region, as Apple's `Locale.current` reads Catalan in Spain ("en-ES").
 */
fun Configuration.shownLocale(): Locale = shownLocale(List(locales.size()) { locales[it] })

/**
 * For an activity's `attachBaseContext`, after its own. A device language the app lacks stays first in Android's configuration
 * while the strings fall back to English, so dates, language names and plurals would follow that language inside English copy.
 */
@SuppressLint("AppBundleLocaleChanges") // It picks the device's language whose split Play installed, or the base's English.
fun ContextThemeWrapper.keepToShownLocale(newBase: Context) {
    applyOverrideConfiguration(Configuration().apply { setLocale(newBase.resources.configuration.shownLocale()) })
}

fun shownLocale(locales: List<Locale>): Locale =
    locales.firstOrNull { it.language in APP_LANGUAGES || it.isBidiPseudolocale() }
        ?: Locale
            .Builder()
            .setLocale(locales.first())
            .setLanguage("en")
            .setScript("")
            .build()

/** Debug builds translate `ar-XB`, Android's right-to-left pseudolocale, for layout checks. */
private fun Locale.isBidiPseudolocale() = language == "ar" && country == "XB"
