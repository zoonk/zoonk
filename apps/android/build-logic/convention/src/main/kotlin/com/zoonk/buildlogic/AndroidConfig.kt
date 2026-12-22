package com.zoonk.buildlogic

import com.android.build.api.dsl.CommonExtension
import org.gradle.api.JavaVersion
import org.gradle.api.Project
import org.gradle.api.services.BuildService
import org.gradle.api.services.BuildServiceParameters
import org.gradle.api.tasks.testing.logging.TestExceptionFormat
import org.gradle.kotlin.dsl.configure
import org.gradle.kotlin.dsl.dependencies
import org.jetbrains.kotlin.compose.compiler.gradle.ComposeCompilerGradlePluginExtension
import org.jetbrains.kotlin.gradle.dsl.KotlinAndroidProjectExtension

/** What every Android module shares: SDKs, Kotlin, Compose, lint and the JVM unit tests. */
internal fun Project.configureAndroid(android: CommonExtension) {
    pluginManager.apply("org.jetbrains.kotlin.plugin.compose")
    // Each module's tests boot Robolectric in a JVM of their own, and one per core starves a machine
    // that is also compiling. CI passes `-Pzoonk.testJvms` once it has restored main's last build,
    // where compiling takes seconds and the cores are free for tests.
    val testJvms =
        gradle.sharedServices.registerIfAbsent("unitTestJvms", TestJvms::class.java) {
            maxParallelUsages.set(
                providers
                    .gradleProperty("zoonk.testJvms")
                    .map(String::toInt)
                    .orElse((Runtime.getRuntime().availableProcessors() / 2).coerceIn(1, 2)),
            )
        }

    configureSdks(android)

    android.apply {
        buildFeatures.compose = true

        lint.apply {
            abortOnError = true
            lintConfig =
                isolated.rootProject.projectDirectory
                    .file("lint.xml")
                    .asFile
            warningsAsErrors = true
            // Lint skips test sources, and test fixtures are test code too. Each analysis loads the
            // whole classpath before it reads a file, so a fixture's costs as much as a small module's.
            ignoreTestFixturesSources = true
            // With warnings as errors, these newer-version checks would fail an unchanged tree whenever a release ships.
            disable +=
                setOf(
                    "AndroidGradlePluginVersion",
                    "GradleDependency",
                    "NewerVersionAvailable",
                    "OldTargetApi",
                    // A check for lint-rule authors; :lint-checks keeps it.
                    "UElementAsPsi",
                )
        }

        testOptions.apply {
            animationsDisabled = true
            unitTests.isIncludeAndroidResources = true
            unitTests.all { test ->
                test.usesService(testJvms)
                // Robolectric reaches into the JDK's internals.
                test.jvmArgs(
                    "--add-opens=java.base/java.lang=ALL-UNNAMED",
                    "--add-opens=java.base/java.util=ALL-UNNAMED",
                    "--add-opens=java.base/java.io=ALL-UNNAMED",
                    "--add-opens=java.base/java.net=ALL-UNNAMED",
                    "--add-opens=java.base/java.security=ALL-UNNAMED",
                    "--add-opens=java.base/java.text=ALL-UNNAMED",
                    "--add-opens=java.base/jdk.internal.access=ALL-UNNAMED",
                    "--add-opens=java.desktop/java.awt.font=ALL-UNNAMED",
                )
                // A module's tests share one JVM, which spends most of its time booting Robolectric's sandboxes:
                // C2 compilation costs more than it saves there, and C1 alone would shrink the code cache to 48 MB.
                test.jvmArgs("-XX:TieredStopAtLevel=1", "-XX:ReservedCodeCacheSize=240m")
                test.maxHeapSize = "2g"
                // Gradle's short format drops an assertion's message, so a failure in CI would say only its line.
                test.testLogging.exceptionFormat = TestExceptionFormat.FULL
                val shots = providers.gradleProperty("zoonk.shots").getOrElse("")
                val drawOnly = providers.gradleProperty("zoonk.drawOnly").getOrElse("false")
                // Name review render classes *Screenshots or *Shots and run them with -Pzoonk.shots=<folder>.
                if (shots.isEmpty()) test.exclude("**/*Screenshots.class", "**/*Shots.class")
                // Each module draws in a folder of its own: modules run in separate processes, so two using one name would overwrite each other unseen.
                test.systemProperty("zoonk.shots", if (shots.isEmpty()) "" else shots + path.replace(':', '/'))
                test.systemProperty("zoonk.drawOnly", drawOnly)
                // `-Pzoonk.locale=<code>` runs every Robolectric test under that locale (LocaleConfigConfigurer).
                test.systemProperty("zoonk.locale", providers.gradleProperty("zoonk.locale").getOrElse(""))
                // The API's contract, from which `unknownValue` makes an answer holding a value newer than the build.
                test.fixturePath(
                    "zoonk.apiContract",
                    isolated.rootProject.projectDirectory
                        .file("api/openapi.json")
                        .asFile,
                )
                // Core's base-map drawings, which `FixtureBaseMaps` reads as the API serves them.
                test.fixturePath(
                    "zoonk.baseMaps",
                    isolated.rootProject.projectDirectory
                        .file("../../packages/core/src/library/activities/base-maps/generated")
                        .asFile,
                )
            }
        }
    }

    extensions.configure<ComposeCompilerGradlePluginExtension> {
        stabilityConfigurationFiles.add(isolated.rootProject.projectDirectory.file("compose-stability.conf"))
    }

    dependencies { "lintChecks"(project(":lint-checks")) }
}

internal fun Project.configureSdks(android: CommonExtension) {
    android.apply {
        compileSdk { version = release(COMPILE_SDK) { minorApiLevel = COMPILE_SDK_MINOR } }
        buildToolsVersion = "37.0.0"
        defaultConfig.minSdk = MIN_SDK
        defaultConfig.testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
        compileOptions.sourceCompatibility = JavaVersion.VERSION_17
        compileOptions.targetCompatibility = JavaVersion.VERSION_17
    }
    extensions.configure<KotlinAndroidProjectExtension> { configureKotlin(this, compilerOptions) }
}

private const val COMPILE_SDK = 37
private const val COMPILE_SDK_MINOR = 2
internal const val TARGET_SDK = 37
private const val MIN_SDK = 26

internal abstract class TestJvms : BuildService<BuildServiceParameters.None>
