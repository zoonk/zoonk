plugins {
    id("zoonk.android.screens")
}

android {
    namespace = "com.zoonk.schools.today"
}

dependencies {
    implementation(project(":schools:core"))
    implementation(project(":schools:resources"))
    implementation(libs.coil.compose)

    testImplementation(testFixtures(project(":schools:core")))
}
