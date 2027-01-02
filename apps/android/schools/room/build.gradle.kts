plugins {
    id("zoonk.android.screens")
}

android {
    namespace = "com.zoonk.schools.room"
}

dependencies {
    implementation(project(":schools:core"))
    implementation(project(":schools:paper"))
    implementation(project(":schools:resources"))

    testImplementation(testFixtures(project(":schools:core")))
}
