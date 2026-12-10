package com.zoonk.buildlogic

import org.gradle.api.tasks.Input
import org.gradle.api.tasks.InputFiles
import org.gradle.api.tasks.PathSensitive
import org.gradle.api.tasks.PathSensitivity
import org.gradle.api.tasks.testing.Test
import org.gradle.process.CommandLineArgumentProvider
import java.io.File

/**
 * Hands the test JVM a shared fixture's path as `-D<property>=<path>`. The build cache hashes the
 * fixture's contents and not where the checkout sits, so a new worktree replays the test results
 * another worktree already has instead of running every module's tests again.
 */
internal class FixturePath(
    @get:Input val property: String,
    @get:InputFiles @get:PathSensitive(PathSensitivity.RELATIVE) val fixture: File,
) : CommandLineArgumentProvider {
    override fun asArguments() = listOf("-D$property=${fixture.absolutePath}")
}

fun Test.fixturePath(
    property: String,
    fixture: File,
) {
    jvmArgumentProviders.add(FixturePath(property, fixture))
}
