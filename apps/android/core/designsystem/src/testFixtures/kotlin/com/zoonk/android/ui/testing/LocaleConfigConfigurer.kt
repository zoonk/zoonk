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
    globalConfigProviders: Array<GlobalConfigProvider>,
) : ConfigConfigurer(packagePropertiesLoader, globalConfigProviders) {
    override fun defaultConfig(): Config = withLocale(super.defaultConfig())

    override fun merge(
        parentConfig: Config,
        childConfig: Config,
    ): Config = withLocale(super.merge(parentConfig, childConfig))
}

private fun withLocale(config: Config): Config {
    val locale = System.getProperty("zoonk.locale").orEmpty()

    if (locale.isEmpty() || namesLocale(config.qualifiers)) return config

    return Config.Builder(config).setQualifiers("${config.qualifiers} +$locale".trim()).build()
}

/** Two- and three-letter qualifiers that aren't a language. */
private val notLanguages = setOf("car", "ltr", "rtl", "tv")

private fun namesLocale(qualifiers: String): Boolean =
    qualifiers.split(' ', '+', '-').any { it.matches(Regex("[a-z]{2,3}")) && it !in notLanguages }
