package com.zoonk.buildlogic

import com.android.build.api.variant.LibraryAndroidComponentsExtension
import org.gradle.api.DefaultTask
import org.gradle.api.Project
import org.gradle.api.file.ConfigurableFileCollection
import org.gradle.api.file.DirectoryProperty
import org.gradle.api.file.RegularFileProperty
import org.gradle.api.provider.Property
import org.gradle.api.tasks.CacheableTask
import org.gradle.api.tasks.Input
import org.gradle.api.tasks.InputFiles
import org.gradle.api.tasks.Internal
import org.gradle.api.tasks.OutputDirectory
import org.gradle.api.tasks.PathSensitive
import org.gradle.api.tasks.PathSensitivity
import org.gradle.api.tasks.TaskAction
import org.gradle.kotlin.dsl.configure
import org.gradle.kotlin.dsl.register
import org.gradle.process.ExecOperations
import javax.inject.Inject

/** Writes `values-<language>` for the English in `res/values` from the translations every app shares (packages/i18n). */
@CacheableTask
abstract class GenerateTranslations
    @Inject
    constructor(
        private val exec: ExecOperations,
    ) : DefaultTask() {
        @get:InputFiles
        @get:PathSensitive(PathSensitivity.RELATIVE)
        abstract val sources: ConfigurableFileCollection

        /** Whose strings: `learners` or `schools`, as `android-catalogs.ts` names them. */
        @get:Input
        abstract val app: Property<String>

        /** Fails on a missing translation, which otherwise shows in English. */
        @get:Input
        abstract val strict: Property<Boolean>

        @get:Internal
        abstract val generator: RegularFileProperty

        @get:OutputDirectory
        abstract val output: DirectoryProperty

        @TaskAction
        fun generate() {
            exec.exec {
                commandLine("node", generator.get().asFile.path, "android", output.get().asFile.path, "--app", app.get())
                if (strict.get()) args("--strict")
            }
        }
    }

/** Adds the app's translations to the module that holds its English, from the web catalogs that share its words. */
fun Project.translateResources(
    app: String,
    webCatalogs: List<String>,
    strict: (buildType: String?) -> Boolean,
) {
    extensions.configure<LibraryAndroidComponentsExtension> {
        onVariants { variant ->
            val repository = isolated.rootProject.projectDirectory.dir("../..")
            val i18n = repository.dir("packages/i18n")

            val generate =
                tasks.register<GenerateTranslations>("generate${variant.name.replaceFirstChar { it.uppercase() }}Translations") {
                    this.app.set(app)
                    generator.set(i18n.file("src/native/generate.ts"))
                    this.strict.set(strict(variant.buildType))
                    sources.from(
                        fileTree("src/main/res/values") { include("strings*.xml") },
                        webCatalogs.map { fileTree(repository.dir("$it/messages")) { include("*.po") } },
                        fileTree(i18n.dir("src")) { include("native/*.ts", "translations/*.ts") },
                        i18n.file("package.json"),
                        repository.file("packages/utils/src/locale.ts"),
                        repository.file("pnpm-workspace.yaml"),
                    )
                }

            variant.sources.res?.addGeneratedSourceDirectory(generate, GenerateTranslations::output)
        }
    }
}
