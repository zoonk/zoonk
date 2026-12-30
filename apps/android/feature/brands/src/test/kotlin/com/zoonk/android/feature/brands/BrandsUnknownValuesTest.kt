package com.zoonk.android.feature.brands

import androidx.activity.ComponentActivity
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.unit.dp
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.data.knownValue
import com.zoonk.android.data.unknownValue
import com.zoonk.android.ui.testing.ShownWords
import com.zoonk.api.models.BrandOpening
import com.zoonk.api.models.BrandOpeningPay
import com.zoonk.api.models.BrandOpeningSection
import com.zoonk.api.models.CompanyCourse
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

/** What a company teaches and hires for stays readable when it has a value this build doesn't know. */
@RunWith(AndroidJUnit4::class)
class BrandsUnknownValuesTest {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    private val shown by lazy { ShownWords(compose) }

    @Test
    fun aLessonOfANewKindStillShowsOnItsPage() {
        val lesson = unknownValue<CompanyCourse>("CompanyCourse.kind")

        assertTrue(lesson.title in shownLessons(lesson))
        assertEquals(shownLessons(lesson.copy(kind = CompanyCourse.Kind.WHY)), shownLessons(lesson))
    }

    @Test
    fun whatAJobSaysInWordsThisBuildDoesNotKnowIsLeftOut() {
        assertTrue(shownFacts(knownValue("BrandOpening.workMode")).isNotEmpty())
        assertTrue(shownFacts(knownValue("BrandOpening.employment")).isNotEmpty())
        val new = listOf<BrandOpening>(unknownValue("BrandOpening.workMode"), unknownValue("BrandOpening.employment"))
        assertTrue(new.all { job -> shown.isEmpty { Column { JobFacts(job) } } })
    }

    @Test
    fun payForAPeriodThisBuildDoesNotKnowShowsTheCompanysOwnWords() {
        val pay = unknownValue<BrandOpeningPay>("BrandOpeningPay.period").copy(words = LINE)

        assertTrue(LINE in shownFacts(knownValue<BrandOpening>("BrandOpening.workMode").copy(pay = pay)))
    }

    @Test
    fun aPartOfAPostingThisBuildDoesNotKnowIsSkipped() {
        val known = knownValue<BrandOpeningSection>("BrandOpeningSection.kind")
        val new = unknownValue<BrandOpeningSection>("BrandOpeningSection.kind")

        assertEquals(
            shown.of { JobSections(listOf(known), known = emptySet()) },
            shown.of { JobSections(listOf(known, new), known = emptySet()) },
        )
    }

    private fun shownFacts(job: BrandOpening) = shown.of { Column { JobFacts(job) } }

    private fun shownLessons(lesson: CompanyCourse) =
        shown.of {
            val finder = rememberCourseFinder(listOf(lesson), courses = emptyList())
            LazyVerticalGrid(GridCells.Fixed(1)) {
                companyLessons(finder, CardLook(color = null, finished = emptySet(), onOpen = {}), 400.dp, nothingYet = {})
            }
        }
}

private const val LINE = "Bikes that fit in a lift"
