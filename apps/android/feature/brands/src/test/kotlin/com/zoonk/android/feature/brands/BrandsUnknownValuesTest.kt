package com.zoonk.android.feature.brands

import androidx.activity.ComponentActivity
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.material3.Text
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.lifecycle.SavedStateHandle
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.data.GenerationRun
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.knownValue
import com.zoonk.android.data.unknownValue
import com.zoonk.android.feature.onboarding.WriteOutcome
import com.zoonk.android.ui.testing.ShownWords
import com.zoonk.android.ui.testing.appString
import com.zoonk.api.models.BrandKind
import com.zoonk.api.models.BrandProfile
import com.zoonk.api.models.BrandRequest
import com.zoonk.api.models.BrandSummary
import com.zoonk.api.models.FollowableBrand
import com.zoonk.api.models.FollowedBrand
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

/** A brand of a kind this build doesn't know is listed, followed and opened as any other, and nobody is named as who made it. */
@RunWith(AndroidJUnit4::class)
class BrandsUnknownValuesTest {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    private val shown by lazy { ShownWords(compose) }

    @Test
    fun aVisitorSeesABrandOfANewKind() {
        val company = knownValue<BrandSummary>("BrandSummary.kind").copy(line = LINE)
        val words = shownList(BrandRows(more = listOf(unknownValue<BrandSummary>("BrandSummary.kind").copy(line = LINE).row())))

        assertEquals(shownList(BrandRows(more = listOf(company.row()))), words)
        assertTrue(words.containsAll(listOf(company.name, LINE)))
        assertTrue(
            appString(R.string.brands_made_by_zoonk) in shownList(BrandRows(more = listOf(company.copy(kind = BrandKind.ZOONK).row()))),
        )
    }

    @Test
    fun aBrandOfANewKindCanBeFollowed() {
        val company = knownValue<FollowableBrand>("FollowableBrand.kind").copy(line = LINE)
        val new = unknownValue<FollowableBrand>("FollowableBrand.kind").copy(line = LINE)
        val words = shownList(BrandRows(more = listOf(BrandToFollow(new).row())))

        assertEquals(shownList(BrandRows(more = listOf(BrandToFollow(company).row()))), words)
        assertTrue(appString(R.string.brands_follow_named, new.name) in words)
    }

    @Test
    fun aFollowedBrandOfANewKindStaysListed() {
        val company = knownValue<FollowedBrand>("FollowedBrand.kind")
        val new = unknownValue<FollowedBrand>("FollowedBrand.kind")
        val words = shownList(BrandRows(following = listOf(new), more = emptyList()))

        assertEquals(shownList(BrandRows(following = listOf(company), more = emptyList())), words)
        assertTrue(new.name in words)
    }

    @Test
    fun thePageOfABrandOfANewKindOpensAndNamesNobodyAsWhoMadeIt() {
        val company = knownValue<BrandProfile>("BrandProfile.kind")
        val new = unknownValue<BrandProfile>("BrandProfile.kind")

        assertEquals(shownPage(company), shownPage(new))
        assertTrue(appString(R.string.brands_not_made_by, company.name) in shownPage(company.copy(kind = BrandKind.ZOONK)))
    }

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

    private fun shownList(rows: BrandRows) =
        shown.of {
            BrandsPage(
                state = LoadState.Loaded(rows),
                query = rememberTextFieldState(),
                found = FoundBrands(),
                rest = null,
                saving = emptySet(),
                isRefreshing = false,
                onRefresh = {},
                onFollow = {},
                onOpen = {},
                onOpenFollowed = {},
                onStartGoal = {},
                onBack = {},
            )
        }

    private fun shownPage(brand: BrandProfile) =
        shown.of {
            BrandPage(
                brand = brand,
                jobs = emptyList(),
                following = false,
                saving = false,
                onFollow = {},
                navigate = {},
                onBack = {},
            ) { madeByNote(brand)?.let { Text(it) } }
        }

    private fun shownRequest(request: BrandRequest): List<String> {
        val plan = CompanyPlanViewModel(SavedStateHandle()) { WriteOutcome.Obsolete }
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
