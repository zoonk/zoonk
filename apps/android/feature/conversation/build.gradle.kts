plugins {
    id("zoonk.android.feature")
}

android {
    namespace = "com.zoonk.android.feature.conversation"
}

dependencies {
    implementation(libs.androidx.compose.material3.adaptive)
    implementation(libs.androidx.core)
    implementation(libs.coil.compose)
}
