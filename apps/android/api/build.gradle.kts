import com.zoonk.buildlogic.fixturePath

plugins {
    id("zoonk.api.client")
}

apiClient {
    contract = "learners"
    packageName = "com.zoonk.api"
}

// `pnpm openapi:generate` writes the code language catalog; the app ships it so code colors offline.
val bundleCatalogs =
    tasks.register<Sync>("bundleCatalogs") {
        from(layout.projectDirectory.file("code-languages.json")) { into("com/zoonk/api") }
        from(isolated.rootProject.projectDirectory.file("../../packages/core/src/library/activities/base-maps/generated/selectable.json")) {
            into("com/zoonk/api")
            rename { "map-regions.json" }
        }
        from(isolated.rootProject.projectDirectory.file("../../packages/player/src/listening/note-weights.json")) { into("com/zoonk/api") }
        into(layout.buildDirectory.dir("generated/catalogs"))
    }

sourceSets.main {
    resources.srcDir(bundleCatalogs)
}

val rootDir = isolated.rootProject.projectDirectory
val goalNextFixtures = rootDir.file("../../packages/core/fixtures/goal-next.json").asFile
val completionStories = rootDir.file("../../packages/core/fixtures/completion-stories.json").asFile

tasks.withType<Test>().configureEach {
    fixturePath("zoonk.goalNextFixtures", goalNextFixtures)
    fixturePath("zoonk.completionStories", completionStories)
    dependsOn("projectContract")
    fixturePath("zoonk.contract", file("build/contract/openapi.json"))
}

dependencies {
    implementation(libs.retrofit.converter.kotlinx.serialization)

    testImplementation(libs.junit)
    testImplementation(libs.kotlinx.coroutines.test)
    testImplementation(libs.okhttp.mockwebserver3)
}
