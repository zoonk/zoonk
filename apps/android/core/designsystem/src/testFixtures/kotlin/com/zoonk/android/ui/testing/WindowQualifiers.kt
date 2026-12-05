package com.zoonk.android.ui.testing

import org.robolectric.RuntimeEnvironment

/**
 * Changes the window as `RuntimeEnvironment.setQualifiers(qualifiers)` does, keeping the locale the test runs in, which a
 * bare call resets to English.
 */
fun setWindowQualifiers(qualifiers: String) {
    val locale = appLocale()
    RuntimeEnvironment.setQualifiers(qualifiers)
    RuntimeEnvironment.setQualifiers("+b+${locale.toLanguageTag().replace('-', '+')}")
}
