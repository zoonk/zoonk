package com.zoonk.android.feature.player.steps

import com.zoonk.android.feature.activities.ActivityFixtures
import com.zoonk.android.feature.player.model.StepContent
import org.junit.Assert.assertEquals
import org.junit.Test

class UnsupportedStepTest {
    @Test
    fun aQuestionWhosePictureThisBuildCannotDrawAsksForTheUpdate() {
        val steps = ActivityFixtures.names.map { ActivityFixtures.step(it) }
        assertEquals(emptyList<String>(), steps.filter { it.forThisApp().isUnsupported }.map { it.id })

        val undrawn =
            steps.map { step ->
                val content = step.content as StepContent.Activity
                step.copy(content = content.copy(frame = content.frame.copy(hasSupportedCanvas = false)))
            }
        assertEquals(emptyList<String>(), undrawn.filterNot { it.forThisApp().isUnsupported }.map { it.id })
    }
}
