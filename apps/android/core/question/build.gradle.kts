plugins {
    id("zoonk.android.library")
    id("zoonk.android.compose")
}

android {
    namespace = "com.zoonk.android.core.question"
}

dependencies {
    implementation(project(":core:runtime"))
    implementation(project(":core:designsystem"))

    implementation(libs.coil.compose)

    testImplementation(project(":core:navigation"))
    testImplementation(testFixtures(project(":core:runtime")))
    testImplementation(testFixtures(project(":core:designsystem")))
}
