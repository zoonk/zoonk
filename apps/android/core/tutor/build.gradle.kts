plugins {
    id("zoonk.android.feature")
}

android {
    namespace = "com.zoonk.android.core.tutor"
}

dependencies {
    implementation(libs.androidx.compose.material3.adaptive)
    implementation(libs.coil.compose)
}
