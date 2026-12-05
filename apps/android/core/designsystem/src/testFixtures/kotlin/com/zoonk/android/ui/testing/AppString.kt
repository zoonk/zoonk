package com.zoonk.android.ui.testing

import androidx.annotation.PluralsRes
import androidx.annotation.StringRes
import org.robolectric.RuntimeEnvironment
import java.util.Locale

/**
 * The app's own text for [id] in the locale the test runs in, so a lookup finds its node in every language
 * (`-Pzoonk.locale=<code>`). Text from a fixture stays a literal.
 */
fun appString(
    @StringRes id: Int,
    vararg args: Any,
): String = RuntimeEnvironment.getApplication().run { if (args.isEmpty()) getString(id) else getString(id, *args) }

fun appPlural(
    @PluralsRes id: Int,
    count: Int,
    vararg args: Any,
): String = RuntimeEnvironment.getApplication().resources.getQuantityString(id, count, *args)

/** The locale the test runs in, for the formatters a screen fills its text with (`formatMinutes`, `languageName`). */
fun appLocale(): Locale =
    RuntimeEnvironment
        .getApplication()
        .resources.configuration.locales[0]
