package com.zoonk.android.feature.goalcontent

import com.zoonk.android.data.knownValue
import com.zoonk.api.models.PathSyllabusSubject
import org.junit.Assert.assertEquals
import org.junit.Test

class SubjectGroupsTest {
    private val subjects =
        listOf(
            subject("Spanish", group = "Day 1"),
            subject("Essay", group = "Day 1"),
            subject("Natural sciences", group = "Day 2"),
            subject("Study skills"),
            subject("Exam strategy", extra = true),
        )

    private fun subject(
        shortName: String,
        group: String? = null,
        extra: Boolean? = null,
    ) = knownValue<PathSyllabusSubject>("PathSyllabusSubject.source").copy(shortName = shortName, group = group, extra = extra)

    @Test
    fun subjectsWithNoHeadingComeFirstAndOptionalStudyLast() {
        val groups = groupSubjects(subjects, modules = false)

        assertEquals(listOf(false to null, false to "Day 1", false to "Day 2", true to null), groups.map { it.extra to it.name })
        assertEquals(listOf("Study skills"), groups[0].subjects.map { it.shortName })
        assertEquals(listOf("Exam strategy"), groups[3].subjects.map { it.shortName })
    }

    @Test
    fun aTestOfOneSubjectSaysItsNameOnceWhenItLeads() {
        val essay = subject("Essay", group = "Essay")
        val law = subject("Law", group = "Law")

        assertEquals(listOf(null, "Law"), groupSubjects(listOf(essay, law), modules = false).map { it.name })
    }

    @Test
    fun aPlansModulesAreOneGroupWithOptionalStudyAfterThem() {
        val groups = groupSubjects(subjects, modules = true)

        assertEquals(listOf(false to null, true to null), groups.map { it.extra to it.name })
        assertEquals(listOf("Exam strategy"), groups[1].subjects.map { it.shortName })
    }
}
