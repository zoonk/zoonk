package com.zoonk.android.feature.settings

import com.zoonk.api.models.MemoryCategory
import com.zoonk.api.models.MemoryFact
import com.zoonk.api.models.MemorySource
import com.zoonk.api.models.ProfileQuestion
import com.zoonk.api.models.ProfileQuestionView
import com.zoonk.api.models.ProfileQuestionViewSaved
import com.zoonk.api.models.ProfileQuestions
import org.junit.Assert.assertEquals
import org.junit.Test
import java.util.UUID
import kotlin.time.Instant

class AboutYouNotesTest {
    private fun question(
        id: ProfileQuestion,
        text: String,
    ) = ProfileQuestionView(
        id = id,
        options = emptyList(),
        saved = ProfileQuestionViewSaved(picks = emptyList(), studies = emptyList(), text = text),
        status = ProfileQuestionView.Status.ANSWERED,
        version = 1,
    )

    private fun fact(
        statement: String,
        source: MemorySource?,
    ) = MemoryFact(
        category = MemoryCategory.BACKGROUND,
        confidence = null,
        createdAt = Instant.fromEpochMilliseconds(0),
        expiresAt = null,
        id = UUID.nameUUIDFromBytes(statement.toByteArray()),
        origin = MemoryFact.Origin.SAID,
        sensitive = false,
        source = source,
        statement = statement,
        updatedAt = Instant.fromEpochMilliseconds(0),
    )

    @Test
    fun everyFactNoQuestionShowsStaysListed() {
        val view = ProfileQuestions(true, listOf(question(ProfileQuestion.WORK, "Nurse"), question(ProfileQuestion.PLAY, "")))
        val facts =
            listOf(
                fact("shown on its row", MemorySource("work", MemorySource.Kind.PROFILE)),
                fact("reworded, so its row is empty", MemorySource("play", MemorySource.Kind.PROFILE)),
                fact("from a chat", MemorySource(null, MemorySource.Kind.CHAT)),
                fact("no source", null),
            )

        assertEquals(
            listOf("reworded, so its row is empty", "from a chat", "no source"),
            findAboutYouNotes(facts, view).map { it.statement },
        )
    }
}
