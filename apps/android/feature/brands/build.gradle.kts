plugins {
    id("zoonk.android.feature")
}

android {
    namespace = "com.zoonk.android.feature.brands"
}

dependencies {
    implementation(project(":core:lesson"))
}
