package com.zoonk.android.feature.missions

import androidx.activity.ComponentActivity
import androidx.compose.material3.Text
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onFirst
import androidx.compose.ui.test.performClick
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.data.knownValue
import com.zoonk.android.data.unknownValue
import com.zoonk.android.feature.session.blockTitle
import com.zoonk.android.feature.speaking.SpeakingPaperSection
import com.zoonk.android.feature.wait.icon
import com.zoonk.android.feature.writing.WrittenStandingLine
import com.zoonk.android.ui.testing.ShownWords
import com.zoonk.android.ui.testing.appString
import com.zoonk.api.models.OnboardingStep
import com.zoonk.api.models.OnboardingStepOpens
import com.zoonk.api.models.ReadyLesson
import com.zoonk.api.models.SpeakingPaper
import com.zoonk.api.models.SpeakingPaperTask
import com.zoonk.api.models.StudyBlock
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import java.util.UUID

@RunWith(AndroidJUnit4::class)
class SharedScreensUnknownValuesTest {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    @Test
    fun aStepHeldByAReasonThisBuildDoesNotKnowOpensNothingAndGivesNoOther() {
        val opens = knownValue<OnboardingStepOpens>("OnboardingStepOpens")
        val held = unknownValue<OnboardingStep>("OnboardingStep.blockedBy").copy(opens = opens, state = OnboardingStep.State.OPEN)
        var line: String? = "not composed"
        compose.setContent { line = blockedLine(held, "exams") }
        compose.waitForIdle()

        assertNull(held.opensNow())
        assertNull(line)
        assertNotNull(held.copy(blockedBy = null).opensNow())
    }

    @Test
    fun aSpeakingTaskShowsAlikeInANewModeOrOnNewMaterialAndNamesNoPartnerItDoesNotKnow() {
        val shown = ShownWords(compose)

        fun words(task: SpeakingPaperTask) =
            shown.of(then = { compose.onAllNodes(hasClickAction()).onFirst().performClick() }) {
                val paper = knownValue<SpeakingPaper>("SpeakingPaper.level").copy(tasks = listOf(task))
                SpeakingPaperSection(paper, UUID(0, 1), open = {}, openWeb = {})
            }

        val known = words(knownValue("SpeakingPaperTask.role"))
        assertEquals(known, words(unknownValue("SpeakingPaperTask.mode")))
        assertEquals(known, words(unknownValue("SpeakingPaperTask.stimulus")))

        val newRole = words(unknownValue("SpeakingPaperTask.role"))
        val roles = listOf(appString(R.string.conversation_role_examiner_label), appString(R.string.conversation_role_partner_label))
        assertTrue(known.any { it in roles })
        assertEquals(known.filterNot { it in roles }, newRole)
    }

    @Test
    fun aBlockThatOpensSomewhereNewKeepsItsName() {
        val shown = ShownWords(compose)

        fun words(block: StudyBlock) = shown.of { Text(blockTitle(block)) }

        assertEquals(words(knownValue("StudyBlock.screen")), words(unknownValue("StudyBlock.screen")))
    }

    @Test
    fun aWrittenPartWithANewStandingSaysNoVerdict() {
        assertTrue(ShownWords(compose).isEmpty { WrittenStandingLine(unknownValue("WrittenPartPoints.standing")) })
    }

    @Test
    fun aReadyLessonForANewKindOfGoalHasTheLessonsMark() {
        val lesson = unknownValue<ReadyLesson>("ReadyLesson.kind")

        assertEquals(ReadyLesson.Kind.LEARN.icon, lesson.kind.icon)
        assertFalse(lesson.kind.icon == ReadyLesson.Kind.EXAM.icon)
    }
}
