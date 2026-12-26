import org.gradle.api.Plugin
import org.gradle.api.Project
import org.gradle.kotlin.dsl.apply
import org.gradle.kotlin.dsl.dependencies

/** One product area of Zoonk's own app. */
class AndroidFeatureConventionPlugin : Plugin<Project> {
    override fun apply(target: Project) {
        with(target) {
            apply(plugin = "zoonk.android.screens")

            dependencies {
                listOf(":core:navigation", ":core:data", ":core:ui").forEach { "implementation"(project(it)) }
                listOf(":core:data", ":core:navigation").forEach { "testImplementation"(testFixtures(project(it))) }
            }
        }
    }
}
