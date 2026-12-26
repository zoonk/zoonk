package com.zoonk.buildlogic

import com.android.build.api.variant.ApplicationAndroidComponentsExtension
import org.gradle.api.Project
import org.gradle.kotlin.dsl.configure

/** What AGP's manifest merge leaves out of its inputs, without which a cached build carries another checkout's paths. */
internal fun Project.trackManifestMerge() {
    extensions.configure<ApplicationAndroidComponentsExtension> {
        onVariants { variant ->
            val suffix = variant.name.replaceFirstChar { it.uppercase() }
            val manifestMerge = tasks.named { it == "process${suffix}MainManifest" }

            // AGP writes absolute source paths into the merge report and blame file (zoonk/zoonk#2318).
            manifestMerge.configureEach {
                inputs.property("manifestSourceRoot", layout.projectDirectory.asFile.absolutePath)
            }

            // AGP 9.5 tracks only the paths to the merged manifest and report. https://issuetracker.google.com/issues/582928429
            tasks.named { it == "lintReport$suffix" || it == "lintVitalReport$suffix" }.configureEach {
                inputs.files(manifestMerge).withPropertyName("manifestMergeOutputs")
            }
        }
    }
}
