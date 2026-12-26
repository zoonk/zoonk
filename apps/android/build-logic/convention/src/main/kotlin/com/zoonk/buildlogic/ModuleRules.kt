package com.zoonk.buildlogic

import org.gradle.api.GradleException
import org.gradle.api.Project
import org.gradle.api.artifacts.ProjectDependency
import org.gradle.kotlin.dsl.withType

/** What Zoonk's own app and Zoonk School both stand on. None of it knows a learner's stores, screens or places. */
private val SHARED = setOf(":api", ":core:designsystem", ":core:lesson", ":core:question", ":core:resources", ":core:runtime")

private const val GUIDE = "apps/android/AGENTS.md, Scope and architecture"

/**
 * Two apps, one lesson: what one app's module may stand on.
 *
 * Gradle builds, lints and tests a module after everything it depends on, so features that depend on each other wait in line too.
 */
internal fun Project.keepModulesApart() {
    val module = path
    configurations.configureEach {
        val configuration = name
        dependencies.withType<ProjectDependency>().configureEach {
            // Gradle adds a module to its own tests.
            if (path != module) refusal(module, path, configuration)?.let { throw GradleException("$it ($GUIDE).") }
        }
    }
    refuseLessonCode()
}

private fun refusal(
    module: String,
    on: String,
    configuration: String,
): String? {
    val here = "$module can't depend on $on ($configuration)"
    val isSchools = module.startsWith(":schools:")
    val isTest = configuration.startsWith("test") || configuration.contains("Test")
    return when {
        isSchools && !on.startsWith(":schools:") && on !in SHARED && on != ":lint-checks" -> {
            "$here: Zoonk School stands on ${SHARED.joinToString()} and its own modules. Move what both apps need out of the learner's module"
        }

        !isSchools && on.startsWith(":schools:") -> {
            "$here: only Zoonk School's modules use it. Move what both apps need to the shared module that owns it"
        }

        module in SHARED && on !in SHARED && on != ":lint-checks" && !isTest -> {
            "$here: both apps ship $module, so it can't know the learner's. Take it as a parameter, or put the piece in the learner's module"
        }

        on.startsWith(":feature:") && module != ":app" -> {
            "$here: only :app depends on a feature. Move what they share to the core module that owns it, " +
                "or take it as a parameter of the feature's entries that AppEntries fills"
        }

        else -> {
            null
        }
    }
}

/** The packages that draw a lesson: a copy in an app would have to be fixed twice. */
private val LESSON_PACKAGES = listOf("feature/activities", "feature/player/engine", "feature/player/steps", "feature/player/language")

private fun Project.refuseLessonCode() {
    if (path in SHARED || path.startsWith(":core:")) return
    val code = projectDir.resolve("src/main/kotlin/com/zoonk/android")
    LESSON_PACKAGES.map(code::resolve).firstOrNull { it.exists() }?.let {
        throw GradleException(
            "${it.relativeTo(
                projectDir,
            )} is lesson code in $path: a lesson step and an activity live in :core:lesson, which both apps draw ($GUIDE).",
        )
    }
}
