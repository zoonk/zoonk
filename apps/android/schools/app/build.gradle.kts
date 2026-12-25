import com.zoonk.buildlogic.packageLocalApi

plugins {
    id("zoonk.android.application")
}

android {
    namespace = "com.zoonk.schools.app"

    defaultConfig {
        applicationId = "com.zoonk.schools"
        versionCode = providers.gradleProperty("zoonk.versionCode").get().toInt()
        versionName = providers.gradleProperty("zoonk.versionName").get()
    }

    buildTypes {
        debug {
            applicationIdSuffix = ".debug"
            versionNameSuffix = "-debug"
            isPseudoLocalesEnabled = true
            buildConfigField("String", "API_BASE_URL", "\"http://localhost:4000\"")
        }

        // Nothing sends this one to a store yet, so it's never signed.
        release {
            buildConfigField("String", "API_BASE_URL", "\"https://api.zoonk.com\"")
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"))
        }
    }

    buildFeatures {
        buildConfig = true
    }

    lint {
        checkDependencies = true
        // Most strings and pictures of the modules both apps share are the learners' app's, whose own lint finds the unused ones.
        disable += "UnusedResources"
    }

    androidResources {
        generateLocaleConfig = true
        localeFilters +=
            file("../../../../packages/i18n/messages").list().orEmpty().map { it.removeSuffix(".po") }
    }
}

packageLocalApi()

dependencies {
    // First, so our strings that replace a library's (close_sheet) win the resource merge.
    implementation(project(":core:resources"))
    implementation(project(":core:designsystem"))
    implementation(project(":core:runtime"))
    implementation(project(":schools:attendance"))
    implementation(project(":schools:classes"))
    implementation(project(":schools:core"))
    implementation(project(":schools:enter"))
    implementation(project(":schools:family"))
    implementation(project(":schools:messages"))
    implementation(project(":schools:resources"))
    implementation(project(":schools:room"))
    implementation(project(":schools:student"))
    implementation(project(":schools:tests"))
    implementation(project(":schools:today"))
    implementation(project(":schools:writing"))

    implementation(platform(libs.androidx.compose.bom))
    implementation(libs.androidx.activity.compose)
    implementation(libs.androidx.compose.material3)
    implementation(libs.androidx.compose.material3.adaptive)
    implementation(libs.androidx.compose.material3.adaptive.navigation.suite)
    implementation(libs.androidx.lifecycle.runtime.compose)
    implementation(libs.androidx.lifecycle.viewmodel.compose)
    implementation(libs.androidx.lifecycle.viewmodel.navigation3)
    implementation(libs.androidx.navigation3.runtime)
    implementation(libs.androidx.navigation3.ui)
    implementation(libs.coil.compose)
    implementation(libs.kotlinx.coroutines.android)

    debugImplementation(libs.leakcanary.android)
}
