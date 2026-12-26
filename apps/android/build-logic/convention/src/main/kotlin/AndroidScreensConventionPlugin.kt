import org.gradle.api.Plugin
import org.gradle.api.Project
import org.gradle.api.artifacts.VersionCatalogsExtension
import org.gradle.kotlin.dsl.apply
import org.gradle.kotlin.dsl.dependencies
import org.gradle.kotlin.dsl.getByType

/** A module that draws screens or their pieces, with the core modules every app shares. */
class AndroidScreensConventionPlugin : Plugin<Project> {
    override fun apply(target: Project) {
        with(target) {
            apply(plugin = "zoonk.android.library")
            apply(plugin = "zoonk.android.compose")
            apply(plugin = "org.jetbrains.kotlin.plugin.serialization")
            val libs = extensions.getByType<VersionCatalogsExtension>().named("libs")

            dependencies {
                listOf(":core:runtime", ":core:designsystem", ":core:question").forEach { "implementation"(project(it)) }
                listOf("androidx-navigation3-runtime", "kotlinx-serialization-core").forEach {
                    "implementation"(libs.findLibrary(it).get())
                }
                listOf(":core:runtime", ":core:designsystem").forEach { "testImplementation"(testFixtures(project(it))) }
            }
        }
    }
}
