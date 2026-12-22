plugins {
    id("zoonk.android.feature")
}

android {
    namespace = "com.zoonk.android.feature.plan"
}

dependencies {
    implementation(project(":core:tutor"))

    implementation(libs.androidx.compose.material3.adaptive)
    implementation(libs.androidx.compose.material3.adaptive.navigation.suite)
    implementation(libs.androidx.compose.material3.adaptive.navigation3)
    implementation(libs.coil.compose)
}
