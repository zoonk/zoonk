// Only the plugins every module shares: Gradle reruns every task of every module when one of these changes
// version. A plugin one module uses is declared in that module alone.
plugins {
    alias(libs.plugins.android.application) apply false
    alias(libs.plugins.android.library) apply false
    alias(libs.plugins.android.test) apply false
    alias(libs.plugins.compose.compiler) apply false
    alias(libs.plugins.kotlin.jvm) apply false
    alias(libs.plugins.kotlin.serialization) apply false
    // `zoonk.api.client` applies it to both apps' generated clients, and finds it only from here.
    alias(libs.plugins.openapi.generator) apply false
    alias(libs.plugins.spotless)
}

// Globs rooted at each module, never `**/`: a `**` glob walks every build folder, and reading one while a
// compile task writes class files into it fails the check.
val modules = listOf("app", "api", "baselineprofile", "lint-checks", "core/*", "feature/*", "schools/*", "build-logic/*")

spotless {
    kotlin {
        target(modules.map { "$it/src/**/*.kt" })
        ktlint()
    }

    kotlinGradle {
        target(listOf("*.gradle.kts", "build-logic/*.gradle.kts") + modules.map { "$it/*.gradle.kts" })
        ktlint()
    }

    format("misc") {
        target(".editorconfig", ".gitignore", "*.properties", "gradle/**/*.properties")
        trimTrailingWhitespace()
        endWithNewline()
    }
}
