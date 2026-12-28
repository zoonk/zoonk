package com.zoonk.android.feature.brands

import androidx.activity.ComponentActivity
import androidx.compose.foundation.layout.Column
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.lifecycle.SavedStateHandle
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.data.GenerationRun
import com.zoonk.android.data.knownValue
import com.zoonk.android.data.unknownValue
import com.zoonk.android.feature.onboarding.WriteOutcome
import com.zoonk.android.ui.testing.ShownWords
import com.zoonk.android.ui.testing.appString
import com.zoonk.api.models.BrandOpening
import com.zoonk.api.models.BrandOpeningPay
import com.zoonk.api.models.BrandOpeningSection
import com.zoonk.api.models.BrandRequest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

/** What a person brought to a company stays readable when it has a kind or a status this build doesn't know. */
@RunWith(AndroidJUnit4::class)
class BrandsUnknownValuesTest {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    private val shown by lazy { ShownWords(compose) }

    @Test
    fun aFileOfANewKindIsCalledAFile() {
        val document = knownValue<BrandRequest>("BrandRequest.files.kind").copy(fileLine = LINE)
        val new = unknownValue<BrandRequest>("BrandRequest.files.kind").copy(fileLine = LINE)
        val words = shownRequest(new)

        assertEquals(shownRequest(document), words)
        assertTrue(words.containsAll(listOf(appString(R.string.brands_your_file), LINE)))
    }

    @Test
    fun aRequestWithANewStatusKeepsWhatTheLearnerWroteAndCanBeChanged() {
        val request =
            knownValue<BrandRequest>("BrandRequest.files.kind")
                .copy(need = null, status = BrandRequest.Status.UNKNOWN_DEFAULT_OPEN_API, words = LINE)
        val words = shownRequest(request)

        assertTrue(words.containsAll(listOf(appString(R.string.cannot_show_yet), LINE, appString(R.string.brands_change))))
        assertFalse(appString(R.string.load_failed_try_again) in words)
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

    private fun shownRequest(request: BrandRequest): List<String> {
        val plan = CompanyPlanViewModel(SavedStateHandle()) { _, _ -> WriteOutcome.Obsolete }
        return shown.of {
            UnderstoodAsk(
                request = request,
                status = request.status,
                run = GenerationRun(),
                plan = plan,
                restart = AskRestart(start = {}, busy = false, error = null),
                onReconnect = {},
                onChange = {},
                onLearnOnZoonk = {},
                navigate = {},
                onClose = {},
            )
        }
    }
}

private const val LINE = "Bikes that fit in a lift"
