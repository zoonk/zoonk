package com.zoonk.buildlogic

import org.gradle.api.DefaultTask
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
                commandLine("node", generator.get().asFile.path, "android", output.get().asFile.path)
                if (strict.get()) args("--strict")
            }
        }
    }
