package com.zoonk.android.feature.plan

import androidx.activity.ComponentActivity
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.data.knownValue
import com.zoonk.android.data.unknownValue
import com.zoonk.android.feature.goalcontent.ChapterActions
import com.zoonk.android.feature.goalcontent.ChapterPage
import com.zoonk.android.feature.goalcontent.PlanSyllabusSection
import com.zoonk.android.feature.goalcontent.PracticeState
import com.zoonk.android.feature.goalcontent.TopicGroup
import com.zoonk.android.feature.goalcontent.TopicGroupRow
import com.zoonk.android.feature.language.UnitActions
import com.zoonk.android.feature.language.UnitPage
import com.zoonk.android.feature.mindmaps.isDrawing
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.testing.ShownWords
import com.zoonk.android.ui.testing.appString
import com.zoonk.api.models.GoalPreparation
import com.zoonk.api.models.GoalProgress
import com.zoonk.api.models.LanguageUnit
import com.zoonk.api.models.PathGoalChapter
import com.zoonk.api.models.PathSyllabus
import com.zoonk.api.models.PathSyllabusSubject
import com.zoonk.api.models.PathSyllabusTopic
import com.zoonk.api.models.PublicMindMap
import com.zoonk.api.models.SharedMindMap
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

/** A plan's screens with values newer than the build show the rest as it is, and never another value's words. */
@RunWith(AndroidJUnit4::class)
class PlanScreensUnknownValuesTest {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    @Test
    fun howReadyALearnerIsKeepsItsNumbersAndSaysToKeepGoing() {
        val shown = ShownWords(compose)
        val summary = learnerSummary()
        val page = PlanPageState(summary.goals.first(), learnPlan(), summary)

        fun words(progress: GoalProgress) =
            shown.of { PreparationDetails(Standing.Preparation(progress), PlanLinks(rememberAppNavigator(), page)) }

        val known = progress()
        val plain = words(known)
        val stage = unknownValue<GoalPreparation>("GoalPreparation.stage").stage
        assertEquals(plain, words(known.copy(preparation = known.preparation?.copy(stage = stage))))
        assertEquals(plain, words(known.copy(goal = unknownValue<GoalProgress>("GoalProgress.goal.kind").goal)))

        val rule = unknownValue<GoalProgress>("GoalProgress.stillNeeded.rule").stillNeeded.rule
        val newRule = words(known.copy(stillNeeded = known.stillNeeded.copy(left = 3, rule = rule)))
        assertTrue(appString(R.string.plan_next_keep_going) in newRule)
        assertFalse(appString(R.string.plan_next_topics_count_most) in newRule)
    }

    @Test
    fun aChapterShowsAlikeWhateverItsLevelAndItsGoal() {
        val shown = ShownWords(compose)

        fun words(chapter: PathGoalChapter) = shown.of { ChapterPage(chapter, PracticeState(), ChapterActions({}, {}, {}, {})) }

        val known = words(knownValue("PathGoalChapter.goal.kind"))
        assertEquals(known, words(unknownValue("PathGoalChapter.goal.kind")))
        assertEquals(
            words(knownValue("PathGoalChapter.chapter.level")),
            words(unknownValue("PathGoalChapter.chapter.level")),
        )
    }

    @Test
    fun aSubjectLeftOutForANewReasonIsNotInThePlanAndTheRestShowsAlike() {
        val shown = ShownWords(compose)

        fun words(syllabus: PathSyllabus) = shown.of { PlanSyllabusSection(syllabus, onOpenSubject = {}) }

        val syllabus = knownValue<PathSyllabus>("PathSyllabus.knownTopicsReturn")

        fun words(subject: PathSyllabusSubject) = words(syllabus.copy(subjects = listOf(subject)))

        assertEquals(
            words(knownValue<PathSyllabus>("PathSyllabus.knownTopicsReturn")),
            words(unknownValue<PathSyllabus>("PathSyllabus.knownTopicsReturn")),
        )
        assertEquals(
            words(knownValue<PathSyllabusSubject>("PathSyllabusSubject.displayWeight.basis")),
            words(unknownValue<PathSyllabusSubject>("PathSyllabusSubject.displayWeight.basis")),
        )
        val leftOut = words(unknownValue<PathSyllabusSubject>("PathSyllabusSubject.notPlannedReason"))
        assertTrue(leftOut.any { appString(R.string.plan_not_in_your_plan) in it })
    }

    @Test
    fun aTopicAskedInANewWayIsNotSaidToBeAskedALotAndOneLeftOutForANewReasonIsNotInThePlan() {
        val shown = ShownWords(compose)

        fun words(topic: PathSyllabusTopic) =
            shown.of {
                val group = TopicGroup(topic, number = null, text = topic.name, children = emptyList())
                TopicGroupRow(group, showFrequency = true, actions = null, countDigits = 1)
            }

        val often = appString(R.string.goalcontent_asked_a_lot)
        assertTrue(words(knownValue("PathSyllabusTopic.frequency")).any { often in it })
        assertFalse(words(unknownValue("PathSyllabusTopic.frequency")).any { often in it })

        val leftOut = words(unknownValue("PathSyllabusTopic.notPlannedReason"))
        assertTrue(leftOut.any { appString(R.string.plan_not_in_your_plan) in it })
    }

    @Test
    fun aUnitsPatternShowsByItsTitleWhateverItsKind() {
        val shown = ShownWords(compose)

        fun words(unit: LanguageUnit) = shown.of { UnitPage(unit, upNext = false, actions = UnitActions(open = {})) }

        val typos = appString(R.string.language_pattern_typos)
        val new = words(unknownValue("LanguageUnit.pattern.kind"))
        assertEquals(words(knownValue("LanguageUnit.pattern.kind")), new)
        assertFalse(typos in new)
    }

    @Test
    fun aMapInANewStateIsNotSaidToBeStillDrawing() {
        assertFalse(unknownValue<PublicMindMap>("PublicMindMap.status").isDrawing)
        assertFalse(unknownValue<SharedMindMap>("SharedMindMap.status").isDrawing)
        assertTrue(knownValue<PublicMindMap>("PublicMindMap.status").isDrawing)
    }
}
