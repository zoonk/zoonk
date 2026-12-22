package com.zoonk.android.feature.conversation

import androidx.activity.ComponentActivity
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.data.knownValue
import com.zoonk.android.data.recode
import com.zoonk.android.data.unknownValue
import com.zoonk.android.ui.testing.ShownWords
import com.zoonk.api.models.CompletedLanguageConversation
import com.zoonk.api.models.ExamSpeakingFeedback
import com.zoonk.api.models.ExamSpeakingTask
import com.zoonk.api.models.LanguageConversation
import com.zoonk.api.models.SpeakingTask
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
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
                ExamTaskIntro(conversation, exam, prepStartedAt = null, onStartPrep = {}, onClose = {}) {}
            }

        val known = words(knownValue("SpeakingTask.mode"))
        assertEquals(known, words(unknownValue("SpeakingTask.mode")))
        assertEquals(known, words(unknownValue("SpeakingTask.stimulus")))

        val examiner =
            com.zoonk.android.ui.testing
                .appString(com.zoonk.android.R.string.conversation_role_examiner)
        assertEquals(known.filterNot { it == examiner }, words(unknownValue("SpeakingTask.role")))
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
