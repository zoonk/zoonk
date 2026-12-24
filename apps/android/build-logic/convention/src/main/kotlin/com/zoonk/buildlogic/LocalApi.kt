package com.zoonk.buildlogic

import com.android.build.api.artifact.ScopedArtifact
import com.android.build.api.variant.ApplicationAndroidComponentsExtension
import com.android.build.api.variant.ScopedArtifacts
import org.gradle.api.DefaultTask
import org.gradle.api.Project
import org.gradle.api.file.DirectoryProperty
import org.gradle.api.provider.Property
import org.gradle.api.tasks.Input
import org.gradle.api.tasks.OutputDirectory
import org.gradle.api.tasks.TaskAction
import org.gradle.kotlin.dsl.configure
import org.gradle.kotlin.dsl.register
import java.util.Properties

abstract class WriteLocalApiBaseUrlTask : DefaultTask() {
    @get:Input
    abstract val apiBaseUrl: Property<String>

    @get:OutputDirectory
    abstract val outputDirectory: DirectoryProperty

    @TaskAction
    fun write() {
        val file = outputDirectory.file("zoonk-local-api.properties").get().asFile
        file.parentFile.mkdirs()
        file.writeText("apiBaseUrl=${apiBaseUrl.get()}\n")
    }
}

/**
 * Puts the local API a debug build calls in its APK: the one `pnpm dev` wrote for this checkout, or `pnpm dev:direct`'s port.
 * Appended to the debug APK's Java resources only, so a checkout's own URL never invalidates a cached compile or test.
 */
fun Project.packageLocalApi() {
    val localApiBaseUrl =
        providers
            .fileContents(isolated.rootProject.projectDirectory.file("local-development.properties"))
            .asText
            .map { Properties().apply { load(it.reader()) }.getProperty("apiBaseUrl") }
            .orElse("http://localhost:4000")

    extensions.configure<ApplicationAndroidComponentsExtension> {
        onVariants(selector().withBuildType("debug")) { variant ->
            val write =
                tasks.register<WriteLocalApiBaseUrlTask>("write${variant.name.replaceFirstChar(Char::uppercase)}LocalApiBaseUrl") {
                    apiBaseUrl.set(localApiBaseUrl)
                }
            variant.artifacts
                .forScope(ScopedArtifacts.Scope.PROJECT)
                .use(write)
                .toAppend(ScopedArtifact.JAVA_RES, WriteLocalApiBaseUrlTask::outputDirectory)
        }
    }
}
