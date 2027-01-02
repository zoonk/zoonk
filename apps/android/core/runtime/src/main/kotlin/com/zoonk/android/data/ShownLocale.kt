package com.zoonk.android.data

import android.annotation.SuppressLint
import android.content.ComponentCallbacks
import android.content.Context
import android.content.res.Configuration
import android.view.ContextThemeWrapper
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import java.util.Locale

/** Main's languages in the order it lists them, which the apps' translations match. */
val APP_LANGUAGES = setOf("en", "es", "pt", "fr", "de", "it", "ja", "ko", "tr", "pl")

/**
 * The locale of the app's copy: the first of the device's locales in a language Zoonk has, else
 * English in the first one's region, as Apple's `Locale.current` reads Catalan in Spain ("en-ES").
 */
fun Configuration.shownLocale(): Locale = shownLocale(List(locales.size()) { locales[it] })

/**
 * For an activity's `attachBaseContext`, after its own. A device language the app lacks stays first in Android's configuration
 * while the strings fall back to English, so dates, language names and plurals would follow that language inside English copy.
 */
@SuppressLint("AppBundleLocaleChanges") // Each app's install carries every language, which lint can't see from this module.
fun ContextThemeWrapper.keepToShownLocale(newBase: Context) {
    applyOverrideConfiguration(Configuration().apply { setLocale(newBase.resources.configuration.shownLocale()) })
}

/** The language the app shows, again each time the learner or the system changes it. */
fun Context.shownLanguage(): Flow<String> =
    callbackFlow {
        val callbacks =
            object : ComponentCallbacks {
                override fun onConfigurationChanged(newConfig: Configuration) {
                    trySend(newConfig.shownLanguage())
                }

                @Deprecated("Superseded by onTrimMemory, which this doesn't need.")
                override fun onLowMemory() = Unit
            }
        trySend(resources.configuration.shownLanguage())
        registerComponentCallbacks(callbacks)
        awaitClose { unregisterComponentCallbacks(callbacks) }
    }

private fun Configuration.shownLanguage() = shownLocale().language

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
