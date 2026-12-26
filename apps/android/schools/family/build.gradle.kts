plugins {
    id("zoonk.android.screens")
}

android {
    namespace = "com.zoonk.schools.family"
}

dependencies {
    implementation(project(":schools:core"))
    implementation(project(":schools:resources"))

    testImplementation(testFixtures(project(":schools:core")))
}
