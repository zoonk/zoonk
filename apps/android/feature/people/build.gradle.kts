plugins {
    id("zoonk.android.feature")
}

android {
    namespace = "com.zoonk.android.feature.people"
}

dependencies {
    implementation(libs.coil.compose)
}
