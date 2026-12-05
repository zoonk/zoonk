package com.zoonk.android.feature.story

import com.zoonk.android.feature.session.decodeFixture
import com.zoonk.android.feature.session.fixture
import com.zoonk.api.models.StudyBlock
import com.zoonk.api.models.StudyBlockCompletion
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class StoryQueueTest {
    @Test
    fun mistakesPracticeKeepsUpNext() {
        assertTrue(queue(StudyBlock.Screen.MISTAKES_PRACTICE, StudyBlock.Kind.PRACTICE).upNextInPlace)
    }

    @Test
    fun aChallengeWritingTaskOrMistakePatternOpensOnItsOwnScreen() {
        assertFalse(queue(StudyBlock.Screen.CHALLENGE, StudyBlock.Kind.CHECKPOINT).upNextInPlace)
        assertFalse(queue(StudyBlock.Screen.ESSAY, StudyBlock.Kind.PRODUCE).upNextInPlace)
        assertFalse(queue(StudyBlock.Screen.PATTERN, StudyBlock.Kind.PRACTICE).upNextInPlace)
    }

    private fun queue(
        screen: StudyBlock.Screen,
        kind: StudyBlock.Kind,
    ): StoryQueue {
        val block = fixture("study-block", "kind" to kind.value, "screen" to screen.value)
        val next =
            buildJsonObject {
                put("block", block)
                put("opensInPlayer", false)
                put(
                    "target",
                    buildJsonObject {
                        put("kind", "block")
                        put("blockId", block.getValue("id"))
                    },
                )
            }
        return decodeFixture<StudyBlockCompletion>("study-block-completion", "next" to next).queue
    }
}
