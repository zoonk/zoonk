package com.zoonk.api

import com.zoonk.api.models.LibraryLessonCompletion
import com.zoonk.api.models.StudyBlockCompletion
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Test
import java.io.File

class CompletionStoryCompatibilityTest {
    @Test
    fun readsStoryCompletionsFromOldAndNewServers() {
        val fixtures = File("../../../packages/core/fixtures/completion-stories.json")
        val scenarios = ApiJson.parseToJsonElement(fixtures.readText()).jsonObject
        scenarios.forEach { (name, response) ->
            if (name == "standalone-lesson") {
                assertNotNull(ApiJson.decodeFromJsonElement<LibraryLessonCompletion>(response).story)
            } else {
                val completion = ApiJson.decodeFromJsonElement<StudyBlockCompletion>(response)
                assertEquals(name == "old-server", completion.story == null)
            }
        }
    }
}
