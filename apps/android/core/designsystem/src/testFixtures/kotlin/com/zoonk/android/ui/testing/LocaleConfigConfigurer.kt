package com.zoonk.android.ui.testing

import org.robolectric.annotation.Config
import org.robolectric.pluginapi.config.GlobalConfigProvider
import org.robolectric.plugins.ConfigConfigurer
import org.robolectric.plugins.PackagePropertiesLoader
import org.robolectric.util.inject.Supersedes

/**
 * Runs every Robolectric test under the locale `-Pzoonk.locale=<code>` names (`de`, `pt-rBR`), so the render and flow
 * suites check a translated screen. A test whose qualifiers name a locale keeps its own.
 */
@Supersedes(ConfigConfigurer::class)
class LocaleConfigConfigurer(
    packagePropertiesLoader: PackagePropertiesLoader,
    globalConfigProvider: GlobalConfigProvider,
) : ConfigConfigurer(packagePropertiesLoader, globalConfigProvider) {
    override fun merge(
        parentConfig: Config,
        childConfig: Config,
    ): Config {
        val merged = super.merge(parentConfig, childConfig)
        val locale = System.getProperty("zoonk.locale").orEmpty()

        if (locale.isEmpty() || namesLocale(merged.qualifiers)) return merged

        return Config.Builder(merged).setQualifiers("${merged.qualifiers} +$locale".trim()).build()
    }
}

/** Two- and three-letter qualifiers that aren't a language. */
private val notLanguages = setOf("car", "ltr", "rtl", "tv")

private fun namesLocale(qualifiers: String): Boolean =
    qualifiers.split(' ', '+', '-').any { it.matches(Regex("[a-z]{2,3}")) && it !in notLanguages }
