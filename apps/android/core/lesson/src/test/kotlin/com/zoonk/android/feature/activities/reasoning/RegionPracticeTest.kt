package com.zoonk.android.feature.activities.reasoning

import com.zoonk.android.feature.activities.ActivityFixtures
import com.zoonk.android.feature.activities.selectionAnswer
import com.zoonk.android.feature.player.engine.practiceReady
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.player.steps.forThisApp
import com.zoonk.api.ApiJson
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class RegionPracticeTest {
    @Test
    fun aMapAcceptsOneOfSeveralAnswersAndNeverSubmitsAContextRegion() {
        val step =
            ActivityFixtures
                .step(
                    ApiJson.parseToJsonElement(
                        """
                        {"check":{"explanation":"Both are in South America.","kind":"interaction"},
                        "fields":{"baseMapId":"americas","places":[],"target":{"count":1,"ids":["BR","AR"]}},
                        "practice":{"bridge":{"text":"Use the map.","title":"Locate a country."},
                        "hints":[{"text":"Tap a shape."},{"text":"Look in the south."}]},
                        "prompt":"Find Brazil or Argentina.","template":"mapExplorer"}
                        """.trimIndent(),
                    ),
                    "map",
                ).forThisApp()

        fun ready(vararg ids: String) = step.practiceReady(LessonAnswer.Activity(selectionAnswer(ids.toList())))
        assertTrue(ready("BR"))
        assertTrue(ready("AR"))
        assertTrue(ready("CA"))
        assertFalse(ready("BR", "AR"))
        assertFalse(ready("GB"))

        val content = (step.content as StepContent.Activity).content

        fun right(vararg ids: String) = regionPractice.isRight?.invoke(content, selectionAnswer(ids.toList())) == true
        assertTrue(right("BR"))
        assertTrue(right("AR"))
        assertFalse(right("CA"))
    }
}
