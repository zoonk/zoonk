import com.android.build.api.artifact.ScopedArtifact
import com.android.build.api.variant.ScopedArtifacts
import org.gradle.api.DefaultTask
import org.gradle.api.file.DirectoryProperty
import org.gradle.api.provider.Property
import org.gradle.api.tasks.Input
import org.gradle.api.tasks.OutputDirectory
import org.gradle.api.tasks.TaskAction
import java.util.Properties

plugins {
    id("zoonk.android.application")
    alias(libs.plugins.aboutlibraries.android)
    alias(libs.plugins.androidx.baselineprofile)
    alias(libs.plugins.sentry.android)
}

abstract class WriteLocalApiBaseUrlTask : DefaultTask() {
    @get:Input
    abstract val apiBaseUrl: Property<String>

    @get:OutputDirectory
    abstract val outputDirectory: DirectoryProperty

    @TaskAction
    fun write() {
        val file = outputDirectory.file("zoonk-local-api.properties").get().asFile
        file.parentFile.mkdirs()
        file.writeText("apiBaseUrl=${apiBaseUrl.get()}\n")
    }
}

// Written by `pnpm dev`; without it, `pnpm dev:direct`'s port.
// Appended to debug APK Java resources only so per-worktree API URLs never invalidate
// `:app:compileDebugKotlin` or `:app:testDebugUnitTest` build caches.
val localApiBaseUrl =
    providers
        .fileContents(isolated.rootProject.projectDirectory.file("local-development.properties"))
        .asText
        .map { Properties().apply { load(it.reader()) }.getProperty("apiBaseUrl") }
        .orElse("http://localhost:4000")

// Firebase's config for study reminder pushes, from the project's console with com.zoonk and com.zoonk.debug
// registered. Builds without it start no Firebase, and turning push on fails as offline would.
if (file("google-services.json").exists()) apply(plugin = "com.google.gms.google-services")

android {
    // The resources module took `com.zoonk.android`, so its `R` keeps that name.
    namespace = "com.zoonk.android.app"

    defaultConfig {
        applicationId = "com.zoonk"
        versionCode = providers.gradleProperty("zoonk.versionCode").get().toInt()
        versionName = providers.gradleProperty("zoonk.versionName").get()
    }

    // Play's upload key. Only `make release` names it, so every other release build (CI's, an agent's check) stays unsigned.
    val uploadSigning =
        providers.gradleProperty("uploadStoreFile").orNull?.let { store ->
            signingConfigs.create("upload") {
                storeFile = file(store)
                storePassword = providers.gradleProperty("uploadStorePassword").get()
                keyAlias = providers.gradleProperty("uploadKeyAlias").get()
                keyPassword = storePassword
            }
        }

    buildTypes {
        debug {
            applicationIdSuffix = ".debug"
            versionNameSuffix = "-debug"
            isPseudoLocalesEnabled = true
            buildConfigField("String", "API_BASE_URL", "\"http://localhost:4000\"")
            buildConfigField("String", "SENTRY_DSN", "\"\"")
            buildConfigField("String", "POSTHOG_PROJECT_TOKEN", "\"\"")
            buildConfigField("String", "POSTHOG_HOST", "\"\"")
        }

        release {
            buildConfigField("String", "API_BASE_URL", "\"https://api.zoonk.com\"")
            buildConfigField("String", "SENTRY_DSN", "\"${providers.gradleProperty("sentryDsn").getOrElse("")}\"")
            buildConfigField("String", "POSTHOG_PROJECT_TOKEN", "\"${providers.gradleProperty("posthogProjectToken").getOrElse("")}\"")
            buildConfigField("String", "POSTHOG_HOST", "\"${providers.gradleProperty("posthogHost").getOrElse("")}\"")
            // Puts the native libraries' symbol tables in the bundle for Play's crash and ANR reports. Every .so comes
            // prebuilt and stripped from a dependency, so FULL would add nothing. Needs the NDK; without it AGP skips this.
            ndk { debugSymbolLevel = "SYMBOL_TABLE" }
            signingConfig = uploadSigning
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
        }
    }

    buildFeatures {
        buildConfig = true
    }

    lint {
        checkDependencies = true
    }

    testOptions {
        unitTests.all { test ->
            // Keep `:app:testDebugUnitTest` independent of per-worktree `local-development.properties` URLs;
            // `:app` has no `src/main/resources`, and debug APKs package `zoonk-local-api.properties` via `mergeDebugJavaResource`.
            test.classpath =
                test.classpath.filter { !(it.name == "java_res.jar" && it.parentFile?.name == "compressDebugJavaRes") }
            // `pnpm android:capture`'s folder: the screens to draw and the local API they load from.
            providers.gradleProperty("zoonk.screens").orNull?.let { test.classpath += files(it) }
        }
    }

    // Every install carries every language. Play otherwise sends only the phone's and downloads another once the learner
    // picks it, and until then, then until the open screen is left, the app stays in English.
    bundle {
        language { enableSplit = false }
    }

    androidResources {
        generateLocaleConfig = true
        // Keeps libraries' translations to the app's languages, so our strings that replace theirs (close_sheet)
        // aren't outranked by a library's regional copy, such as Compose's pt-rBR "Fechar planilha".
        localeFilters +=
            file("../../../packages/i18n/messages").list().orEmpty().map { it.removeSuffix(".po") }
    }
}

androidComponents {
    onVariants { variant ->
        val suffix = variant.name.replaceFirstChar { it.uppercase() }
        val manifestMerge = tasks.named { it == "process${suffix}MainManifest" }

        // AGP writes absolute source paths into the merge report and blame file (zoonk/zoonk#2318).
        manifestMerge.configureEach {
            inputs.property("manifestSourceRoot", layout.projectDirectory.asFile.absolutePath)
        }

        // AGP 9.5 tracks only the paths to the merged manifest and report. https://issuetracker.google.com/issues/582928429
        tasks.named { it == "lintReport$suffix" || it == "lintVitalReport$suffix" }.configureEach {
            inputs.files(manifestMerge).withPropertyName("manifestMergeOutputs")
        }
    }

    onVariants(selector().withBuildType("debug")) { variant ->
        val writeLocalApiBaseUrl =
            tasks.register<WriteLocalApiBaseUrlTask>("write${variant.name.replaceFirstChar(Char::uppercase)}LocalApiBaseUrl") {
                apiBaseUrl.set(localApiBaseUrl)
            }
        variant.artifacts
            .forScope(ScopedArtifacts.Scope.PROJECT)
            .use(writeLocalApiBaseUrl)
            .toAppend(ScopedArtifact.JAVA_RES, WriteLocalApiBaseUrlTask::outputDirectory)
    }
}

check(!file("src/main/resources").exists()) {
    "apps/android/app/src/main/resources is excluded from debug unit-test classpaths; move shared resources to res/ or assets/."
}

sentry {
    ignoredBuildTypes = setOf("debug")
    org = "zoonk"
    projectName = "zoonk-android"
    // sentry-cli's saved login signs in every shell on the owner's Mac, so only `make release` uploads the
    // mapping; other release builds (every agent's check) embed its id and upload nothing.
    autoUploadProguardMapping = providers.gradleProperty("sentryUploadMapping").map { it.toBoolean() }.orElse(false)
    telemetry = false
    autoInstallation.enabled = false
    tracingInstrumentation {
        // Keep only app-start timing. The API client installs its own interceptor without failed-request events.
        features = emptySet()
        logcat.enabled = false
        webView.enabled = false
    }
}

baselineProfile {
    // Generated by hand on a device and committed (src/release/generated/baselineProfiles), so a build needs no emulator.
    automaticGenerationDuringBuild = false
    dexLayoutOptimization = true
}

aboutLibraries {
    // Online, the plugin downloads license texts with no timeout and caches whatever came back, so the
    // texts it needs are committed under aboutlibraries/licenses, with abcjs's glyphs, which the app copies.
    offlineMode = true
    collect.configPath = layout.projectDirectory.dir("aboutlibraries")
}

dependencies {
    // First, so our strings that replace a library's (close_sheet) win the resource merge.
    implementation(project(":core:resources"))
    implementation(project(":core:navigation"))
    implementation(project(":core:data"))
    implementation(project(":core:designsystem"))
    implementation(project(":core:lesson"))
    implementation(project(":core:tutor"))
    implementation(project(":core:ui"))
    implementation(project(":feature:account"))
    implementation(project(":feature:brands"))
    implementation(project(":feature:catalog"))
    implementation(project(":feature:conversation"))
    implementation(project(":feature:exam"))
    implementation(project(":feature:onboarding"))
    implementation(project(":feature:plan"))
    implementation(project(":feature:practice"))
    implementation(project(":feature:player"))
    implementation(project(":feature:today"))
    implementation(libs.androidx.activity.compose)
    implementation(libs.androidx.annotation)
    implementation(libs.androidx.lifecycle.runtime.compose)

    val composeBom = platform(libs.androidx.compose.bom)
    implementation(composeBom)
    implementation(libs.androidx.compose.material3)
    implementation(libs.androidx.compose.material3.adaptive.navigation.suite)
    implementation(libs.androidx.compose.ui.tooling.preview)

    // Navigation, routes and the adaptive shell.
    implementation(libs.androidx.compose.material3.adaptive)
    implementation(libs.androidx.compose.material3.adaptive.navigation3)
    implementation(libs.androidx.lifecycle.viewmodel.compose)
    implementation(libs.androidx.navigation3.runtime)
    implementation(libs.androidx.navigation3.ui)
    implementation(libs.androidx.navigationevent.compose)
    implementation(libs.kotlinx.coroutines.android)
    implementation(libs.kotlinx.coroutines.play.services)
    implementation(libs.play.review)

    implementation(project(":api"))
    implementation(libs.coil.compose)

    baselineProfile(project(":baselineprofile"))

    // The licenses screen.
    implementation(libs.aboutlibraries.core)

    // Crash and error reports.
    implementation(libs.sentry.android)

    // Product analytics.
    implementation(libs.posthog.android)

    debugImplementation(libs.androidx.compose.ui.test.manifest)
    debugImplementation(libs.androidx.compose.ui.tooling)
    debugImplementation(libs.leakcanary.android)

    testImplementation(testFixtures(project(":core:data")))
    testImplementation(testFixtures(project(":core:designsystem")))
    testImplementation(testFixtures(project(":core:navigation")))
    testImplementation(testFixtures(project(":core:designsystem")))
    testImplementation(composeBom)
    testImplementation(libs.androidx.compose.ui.test.junit4)
    testImplementation(libs.androidx.test.ext.junit)
    testImplementation(libs.junit)
    testImplementation(libs.robolectric)
    testImplementation(libs.kotlinx.coroutines.test)
    testImplementation(libs.okhttp.mockwebserver3)

    androidTestImplementation(composeBom)
    androidTestImplementation(libs.androidx.compose.ui.test.junit4)
    androidTestImplementation(libs.androidx.test.espresso.core)
    androidTestImplementation(libs.androidx.test.ext.junit)
    androidTestImplementation(libs.androidx.test.runner)
    androidTestImplementation(libs.webrtc)
}
