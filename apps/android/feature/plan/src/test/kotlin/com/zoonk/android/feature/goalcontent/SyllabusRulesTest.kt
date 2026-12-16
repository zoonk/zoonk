package com.zoonk.android.feature.goalcontent

import org.junit.Assert.assertEquals
import org.junit.Test

class SyllabusRulesTest {
    @Test
    fun theRevealCountsOnlyKeptExamSubjectsAndUsesPhasesForOtherGoals() {
        val syllabus = examSyllabus(strategy = true)
        assertEquals(listOf("Essay", "Natural sciences", "Study skills", "Exam strategy"), syllabus.revealSubjects.map { it.shortName })
        assertEquals(emptyList<String>(), modulesSyllabus().revealSubjects.map { it.shortName })
    }

    @Test
    fun subjectsWithNoHeadingComeFirstAndOptionalStudyLast() {
        val groups = groupSubjects(examSyllabus(strategy = true).subjects, modules = false)

        assertEquals(listOf(false to null, false to "Day 1", false to "Day 2", true to null), groups.map { it.extra to it.name })
        assertEquals(listOf("Study skills"), groups[0].subjects.map { it.shortName })
        assertEquals(listOf("Exam strategy"), groups[3].subjects.map { it.shortName })
    }

    @Test
    fun aPlansModulesAreOneGroupWithOptionalStudyAfterThem() {
        val groups = groupSubjects(examSyllabus(strategy = true).subjects, modules = true)

        assertEquals(listOf(false to null, true to null), groups.map { it.extra to it.name })
        assertEquals(listOf("Exam strategy"), groups[1].subjects.map { it.shortName })
    }
}
