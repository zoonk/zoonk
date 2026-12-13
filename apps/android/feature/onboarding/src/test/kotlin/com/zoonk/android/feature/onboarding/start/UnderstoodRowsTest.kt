package com.zoonk.android.feature.onboarding.start

import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.feature.onboarding.goalsUnderstanding
import com.zoonk.api.ApiJson
import com.zoonk.api.models.OnboardingExamDate
import com.zoonk.api.models.PathGoalDraftOutput
import com.zoonk.api.models.PathGoalUnderstandingGoals
import com.zoonk.api.models.ReadingScript
import com.zoonk.api.models.ScriptChoice
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import java.time.LocalDate
import java.util.Locale

@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "en")
class UnderstoodRowsTest {
    private val today = LocalDate.of(2026, 10, 28)
    private val rows = UnderstoodRows(RuntimeEnvironment.getApplication().resources, Locale.US, is24Hour = false, today = today)

    private fun understanding(json: String): PathGoalUnderstandingGoals = ApiJson.decodeFromString(json)

    private fun day(
        date: String,
        source: Boolean = true,
        estimated: Boolean = false,
        closed: Boolean = false,
        sitting: Int = 0,
    ) =
        """{"date":"$date","estimated":$estimated,"label":"Exam","registrationClosed":$closed,"sitting":$sitting,"source":${if (source) """{"title":"Edital 2026","url":"https://exam.gov/edital.pdf"}""" else "null"}}"""

    private fun dateRow(understanding: PathGoalUnderstandingGoals) =
        rows.rows(understanding.goals.single()).single {
            it.editable ==
                EditableField.TargetDate
        }

    @Test
    fun anExamShowsItsSubjectsUnlessItsNameAlreadyNamesThemAll() {
        val details = """{"examSubjects":["국어","수학"]}"""

        fun subjects(name: String) =
            rows.rows(understanding(goalsUnderstanding(title = name, details = details)).goals.single()).find { it.id == "examSubjects" }

        assertEquals("국어 and 수학", subjects("수능 국어")?.value)
        assertNull(subjects("수능 국어 수학"))
    }

    @Test
    fun anAlphabetTheLearnerNamedChangesOnTheCard() {
        val goal = understanding(goalsUnderstanding()).goals.single()
        val serbian =
            goal.copy(
                draft =
                    goal.draft.copy(
                        kind = PathGoalDraftOutput.Kind.LANGUAGE,
                        title = "Learn Serbian",
                        displayName = "Talk with my family",
                        targetLanguage = "sr",
                        readingScript = ReadingScript.LATN,
                        details = emptyMap(),
                    ),
                scriptChoices =
                    listOf(
                        ScriptChoice(ReadingScript.CYRL, "Cyrillic", "Здраво"),
                        ScriptChoice(ReadingScript.LATN, "Latin", "Zdravo"),
                    ),
            )
        val row = rows.rows(serbian).single { it.id == "readingScript" }
        assertEquals("Latin", row.value)
        assertEquals(EditableField.ReadingScript, row.editable)
        assertEquals("Latn", row.editDefault)

        val unnamed = serbian.copy(draft = serbian.draft.copy(readingScript = null))
        assertNull(rows.rows(unnamed).firstOrNull { it.id == "readingScript" })
    }

    @Test fun aPastExamDateNeverShowsNegativeDaysLeft() {
        val row = dateRow(understanding(goalsUnderstanding(examDates = "[${day("2026-10-20")}]", targetDate = "2026-10-20")))
        assertNull(row.note)
    }

    @Test
    fun anOfficialDateCountsDownWithItsSource() {
        val row = dateRow(understanding(goalsUnderstanding(examDates = "[${day("2026-11-08")}]", targetDate = "2026-11-08")))

        assertEquals("Exam date", row.label)
        assertEquals("Nov\u00a08,\u00a02026", row.value)
        assertEquals("11 days left", row.note)
        assertEquals(RowSource("Edital 2026", "https://exam.gov/edital.pdf"), row.source)
        assertNull(row.suggestedDate)
    }

    @Test
    fun anExamHeldSeveralTimesAYearAsksWhichSitting() {
        val dates =
            listOf("2026-12-05", "2027-03-06", "2027-06-05", "2027-09-04")
                .mapIndexed { sitting, date -> day(date, sitting = sitting) }
                .joinToString(",")
        val row = dateRow(understanding(goalsUnderstanding(examDates = "[$dates]")))

        assertEquals("Pick your date", row.value)
        assertEquals(listOf("2026-12-05", "2027-03-06", "2027-06-05").map(LocalDate::parse), row.choiceDates)
    }

    @Test
    fun aMonthTheLearnerNamedStaysUntilTheyPickTheNoticesDay() {
        val row =
            dateRow(
                understanding(
                    goalsUnderstanding(
                        details = """{"examMonth":12,"examYear":2026}""",
                        examDates = "[${day("2026-11-08")},${day("2026-11-15")}]",
                    ),
                ),
            )

        assertEquals("December\u00a02026", row.value)
        assertEquals("The official exam date is November\u00a08. Use it?", row.note)
        assertEquals(LocalDate.of(2026, 11, 8), row.suggestedDate)
    }

    @Test
    fun sittingsAreTheDatesCoreGroupsAndClosedOnesAreSkipped() {
        val days =
            listOf(day("2026-11-08"), day("2026-11-15"), day("2027-03-06", closed = true, sitting = 1), day("2027-06-05", sitting = 2))
                .map { ApiJson.decodeFromString<OnboardingExamDate>(it) }

        val phases =
            listOf(day("2026-03-29"), day("2026-04-25"), day("2026-05-03"))
                .map { ApiJson.decodeFromString<OnboardingExamDate>(it) }

        assertEquals(3, ExamSittings.group(days).size)
        assertEquals(false, ExamSittings.hasSeveral(phases))
        assertEquals(listOf("2026-11-08", "2027-06-05").map(LocalDate::parse), ExamSittings.openSittings(3, days, today).map { it.day })
        assertEquals(
            listOf("2027-06-05").map(LocalDate::parse),
            ExamSittings.learnerSitting(days, today, LocalDate.of(2027, 6, 1))?.map { it.day },
        )
    }
}
