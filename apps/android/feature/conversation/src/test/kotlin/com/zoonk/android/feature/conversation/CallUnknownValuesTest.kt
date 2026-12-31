package com.zoonk.android.feature.conversation

import androidx.activity.ComponentActivity
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.data.knownValue
import com.zoonk.android.data.recode
import com.zoonk.android.data.unknownValue
import com.zoonk.android.ui.testing.ShownWords
import com.zoonk.android.ui.testing.appString
import com.zoonk.api.models.CallPage
import com.zoonk.api.models.CompletedLanguageConversation
import com.zoonk.api.models.ExamSpeakingFeedback
import com.zoonk.api.models.ExamSpeakingTask
import com.zoonk.api.models.LanguageConversation
import com.zoonk.api.models.SpeakingPaperTask
import com.zoonk.api.models.SpeakingPaperTaskLastTry
import com.zoonk.api.models.SpeakingTask
import com.zoonk.api.models.SpeakingTaskPreview
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class CallUnknownValuesTest {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    @Test
    fun anExamsTaskShowsAlikeInANewModeOrOnNewMaterialAndNamesNoPartnerItDoesNotKnow() {
        val shown = ShownWords(compose)
        val conversation = conversation(java.util.UUID(0, 1))

        fun words(task: SpeakingTask) =
            shown.of {
                val exam = knownValue<ExamSpeakingTask>("ExamSpeakingTask.level").copy(task = task)
                ExamTaskIntro(conversation, exam, prepStartedAt = null, onStartPrep = {}, onClose = {}, lastResult = {}) {}
            }

        val known = words(knownValue("SpeakingTask.mode"))
        assertEquals(known, words(unknownValue("SpeakingTask.mode")))
        assertEquals(known, words(unknownValue("SpeakingTask.stimulus")))

        val examiner = appString(R.string.conversation_role_examiner)
        assertEquals(known.filterNot { it == examiner }, words(unknownValue("SpeakingTask.role")))
    }

    @Test
    fun aTaskNotWrittenYetNamesNoPartnerAndNoLevelItDoesNotKnow() {
        val shown = ShownWords(compose)
        val preview = knownValue<SpeakingTaskPreview>("SpeakingTaskPreview.level")
        val lastTry = SpeakingPaperTaskLastTry(atLevel = 1, conversationId = java.util.UUID(0, 1), nearLevel = 0, rated = 2)

        fun words(
            level: SpeakingTaskPreview.Level,
            role: SpeakingPaperTask.Role,
        ) = shown.of {
            LazyColumn {
                unwrittenTask(preview.copy(level = level, task = preview.task.copy(lastTry = lastTry, role = role))) {}
            }
        }

        val known = words(preview.level, SpeakingPaperTask.Role.EXAMINER)
        val examiner = appString(R.string.conversation_role_examiner_label)
        assertTrue(examiner in known)

        val newRole = unknownValue<SpeakingPaperTask>("SpeakingPaperTask.role").role
        assertEquals(known.filterNot { it == examiner }, words(preview.level, newRole))

        val newLevel = unknownValue<SpeakingTaskPreview>("SpeakingTaskPreview.level").level
        val withoutScore = words(newLevel, SpeakingPaperTask.Role.EXAMINER)
        assertEquals(1, (known - withoutScore.toSet()).size)
        assertTrue(appString(R.string.speaking_last_result) in withoutScore)
    }

    @Test
    fun aMockForAnExamThisBuildDoesNotKnowKeepsItsPagesName() {
        assertNull(unknownValue<CallPage>("CallPage.mock").knownMock())
        assertNotNull(knownValue<CallPage>("CallPage.mock").knownMock())
    }

    @Test
    fun anEstimateWithANewStandingIsShownWithoutOne() {
        val grade = unknownValue<ExamSpeakingFeedback>("ExamSpeakingFeedback.criteria.standing").criteria.single()
        var text: String? = "not composed"
        compose.setContent { text = standingText(grade.standing, ExamSpeakingTask.Level.B2) }
        compose.waitForIdle()

        assertNull(text)
    }

    @Test
    fun aFinishedCallIsTheSameWhateverItsLevelAndStatus() {
        fun scope(call: CompletedLanguageConversation) = callTutorScope(call.recode<CompletedLanguageConversation, LanguageConversation>())

        val known = scope(knownValue("CompletedLanguageConversation.level"))
        assertEquals(known, scope(unknownValue("CompletedLanguageConversation.level")))
        assertEquals(known, scope(unknownValue("CompletedLanguageConversation.status")))
    }
}
