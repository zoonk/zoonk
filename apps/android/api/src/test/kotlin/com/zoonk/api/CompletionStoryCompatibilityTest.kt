package com.zoonk.api

import com.zoonk.api.models.LibraryLessonCompletion
import com.zoonk.api.models.MistakePracticeCompletion
import com.zoonk.api.models.StudyBlockCompletion
import com.zoonk.api.models.StudyStoryBeat
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Test
import java.io.File

class CompletionStoryCompatibilityTest {
    @Test
    fun readsCompletionStoriesAndQueues() {
        val fixtures = File("../../../packages/core/fixtures/completion-stories.json")
        val scenarios = ApiJson.parseToJsonElement(fixtures.readText()).jsonObject
        scenarios.forEach { (name, response) ->
            if (name == "standalone-lesson") {
                assertNotNull(ApiJson.decodeFromJsonElement<LibraryLessonCompletion>(response).story)
            } else if (name == "mistake-practice" || name == "day-mistake-practice") {
                val practice = ApiJson.decodeFromJsonElement<MistakePracticeCompletion>(response)
                val beat = practice.story.beats.single() as StudyStoryBeat.StudyStoryBeatDoneValue
                assertEquals(1L, beat.value.mistakesFixed)
                val day = if (name == "day-mistake-practice") "2026-09-30" else null
                assertEquals(day, practice.queue?.localDate?.toString())
            } else {
                val completion = ApiJson.decodeFromJsonElement<StudyBlockCompletion>(response)
                assertEquals(name == "no-story", completion.story == null)
                assertEquals("2026-09-30", completion.localDate.toString())
                if (name == "certificate") {
                    val beat = completion.story?.beats?.last() as StudyStoryBeat.StudyStoryBeatCertificateValue
                    assertEquals("Quantum physics from scratch", beat.value.certificate.title)
                }
            }
        }
    }
}
