import org.gradle.api.Plugin
import org.gradle.api.Project
import org.gradle.api.artifacts.VersionCatalogsExtension
import org.gradle.kotlin.dsl.dependencies
import org.gradle.kotlin.dsl.getByType

/** What a module that draws with Compose needs, and its tests. It goes after the plugin that makes the module an app or a library. */
class AndroidComposeConventionPlugin : Plugin<Project> {
    override fun apply(target: Project) {
        with(target) {
            val libs = extensions.getByType<VersionCatalogsExtension>().named("libs")

            fun lib(alias: String) = libs.findLibrary(alias).get()

            dependencies {
                // First, so our strings that replace a library's (close_sheet) win the resource merge.
                "implementation"(project(":core:resources"))
                "implementation"(platform(lib("androidx-compose-bom")))
                listOf(
                    "androidx-activity-compose",
                    "androidx-annotation",
                    "androidx-compose-material3",
                    "androidx-compose-ui-tooling-preview",
                    "androidx-lifecycle-runtime-compose",
                    "androidx-lifecycle-viewmodel-compose",
                    "kotlinx-coroutines-android",
                ).forEach { "implementation"(lib(it)) }

                "debugImplementation"(lib("androidx-compose-ui-test-manifest"))
                "debugImplementation"(lib("androidx-compose-ui-tooling"))

                "testImplementation"(platform(lib("androidx-compose-bom")))
                listOf(
                    "androidx-compose-ui-test-junit4",
                    "androidx-test-ext-junit",
                    "junit",
                    "kotlinx-coroutines-test",
                    "okhttp-mockwebserver3",
                    "robolectric",
                ).forEach { "testImplementation"(lib(it)) }
            }
        }
    }
}
