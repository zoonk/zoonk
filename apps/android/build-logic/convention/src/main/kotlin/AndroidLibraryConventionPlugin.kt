import com.android.build.api.dsl.LibraryExtension
import com.zoonk.buildlogic.TARGET_SDK
import com.zoonk.buildlogic.configureAndroid
import org.gradle.api.GradleException
import org.gradle.api.Plugin
import org.gradle.api.Project
import org.gradle.api.artifacts.ProjectDependency
import org.gradle.kotlin.dsl.apply
import org.gradle.kotlin.dsl.configure
import org.gradle.kotlin.dsl.withType

class AndroidLibraryConventionPlugin : Plugin<Project> {
    override fun apply(target: Project) {
        with(target) {
            apply(plugin = "com.android.library")
            extensions.configure<LibraryExtension> {
                configureAndroid(this)
                // A library has no target SDK of its own; lint and tests judge it by the app's.
                lint.targetSdk = TARGET_SDK
                testOptions.targetSdk = TARGET_SDK
            }
            refuseFeatureDependencies()
        }
    }

    /** Gradle builds, lints and tests a module after everything it depends on, so features that depend on each other wait in line. */
    private fun Project.refuseFeatureDependencies() {
        val module = path
        configurations.configureEach {
            val configuration = name
            dependencies.withType<ProjectDependency>().configureEach {
                // Gradle adds a module to its own tests.
                if (path.startsWith(":feature:") && path != module) {
                    throw GradleException(
                        "$module can't depend on $path ($configuration): only :app depends on a feature. " +
                            "Move what they share to the core module that owns it, or take it as a parameter of the " +
                            "feature's entries that AppEntries fills (apps/android/AGENTS.md, Scope and architecture).",
                    )
                }
            }
        }
    }
}
