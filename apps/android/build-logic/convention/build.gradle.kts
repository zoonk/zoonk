plugins {
    `kotlin-dsl`
}

dependencies {
    compileOnly(libs.android.gradle.api)
    compileOnly(libs.compose.gradle.plugin)
    compileOnly(libs.kotlin.gradle.plugin)
    compileOnly(libs.openapi.generator.gradle.plugin)
}

gradlePlugin {
    plugins {
        register("androidApplication") {
            id = "zoonk.android.application"
            implementationClass = "AndroidApplicationConventionPlugin"
        }
        register("androidLibrary") {
            id = "zoonk.android.library"
            implementationClass = "AndroidLibraryConventionPlugin"
        }
        register("androidCompose") {
            id = "zoonk.android.compose"
            implementationClass = "AndroidComposeConventionPlugin"
        }
        register("androidScreens") {
            id = "zoonk.android.screens"
            implementationClass = "AndroidScreensConventionPlugin"
        }
        register("androidFeature") {
            id = "zoonk.android.feature"
            implementationClass = "AndroidFeatureConventionPlugin"
        }
        register("androidTest") {
            id = "zoonk.android.test"
            implementationClass = "AndroidTestConventionPlugin"
        }
        register("apiClient") {
            id = "zoonk.api.client"
            implementationClass = "ApiClientConventionPlugin"
        }
        register("jvmLibrary") {
            id = "zoonk.jvm.library"
            implementationClass = "JvmLibraryConventionPlugin"
        }
    }
}
