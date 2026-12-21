import com.android.build.api.dsl.TestExtension
import com.zoonk.buildlogic.TARGET_SDK
import com.zoonk.buildlogic.configureSdks
import org.gradle.api.Plugin
import org.gradle.api.Project
import org.gradle.kotlin.dsl.apply
import org.gradle.kotlin.dsl.configure

class AndroidTestConventionPlugin : Plugin<Project> {
    override fun apply(target: Project) {
        with(target) {
            apply(plugin = "com.android.test")
            extensions.configure<TestExtension> {
                configureSdks(this)
                defaultConfig.targetSdk = TARGET_SDK
            }
        }
    }
}
