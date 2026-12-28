package com.zoonk.android.feature.focustest

import androidx.annotation.StringRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.data.TestContext
import com.zoonk.android.data.TestRow
import com.zoonk.android.feature.onboarding.setup.FinishFailed
import com.zoonk.android.feature.onboarding.setup.SetupContent
import com.zoonk.android.feature.onboarding.start.OnboardingActions
import com.zoonk.android.feature.onboarding.start.OnboardingHeading
import com.zoonk.android.feature.placementtest.OfferCard
import com.zoonk.android.feature.placementtest.TestOffer
import com.zoonk.android.feature.placementtest.firstLessonCard
import com.zoonk.android.feature.placementtest.testCard
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.Eyebrow
import com.zoonk.android.ui.components.MutedText
import com.zoonk.api.models.FocusTest
import com.zoonk.api.models.FocusTestLengthOffer
import com.zoonk.api.models.PlacementLength

/**
 * A test screen's one headline, under the test's name, and at most one
 * line under it, said again when [announced] and it changes.
 */
@Composable
internal fun TestHeader(
    title: String,
    description: String? = null,
    announced: Boolean = false,
) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Eyebrow(stringResource(R.string.focustest_title))
        OnboardingHeading(title)
        description?.let { MutedText(it, if (announced) Modifier.semantics { liveRegion = LiveRegionMode.Polite } else Modifier) }
    }
}

/**
 * The Focus test's offer: in onboarding, the quick test or the first lesson; on the plan, each length and "Not now".
 * [onPlan]: the plan is already the learner's, so leaving it doesn't skip a step. [firstLesson]: onboarding's first
 * lesson by its name, where it's known.
 */
@Composable
internal fun ColumnScope.FocusTestOffer(
    test: FocusTest,
    onPlan: Boolean,
    firstLesson: String?,
    pressed: Pressed?,
    failed: Boolean,
    onStart: (PlacementLength) -> Unit,
    onSkip: () -> Unit,
    analytics: TestContext,
) {
    val focus = test.suggestsFocus
    val offers = if (onPlan) test.offers else test.offers.take(1)
    val isChoice = offers.size > 1
    val cards = offers.map { if (isChoice) choiceCard(it) else loneCard(it) }
    TestOffer(
        title =
            when {
                !onPlan -> stringResource(R.string.placementtest_where_to_start)
                focus -> stringResource(R.string.focustest_find_focus)
                else -> stringResource(R.string.focustest_find_start)
            },
        sentence =
            stringResource(if (focus) R.string.focustest_offer_sentence else R.string.focustest_offer_line)
                .takeIf { !isChoice },
        cards = if (onPlan) cards else cards + firstLessonCard(firstLesson),
        initial = cards.first().id,
        pressed = pressed,
        failed = failed,
        onChoose = { row -> offers.firstOrNull { it.length.row == row }?.let { onStart(it.length) } ?: onSkip() },
        test = analytics,
        onNotNow = onSkip.takeIf { onPlan },
    )
}

@Composable
private fun loneCard(offer: FocusTestLengthOffer) =
    testCard(offer.length.row, stringResource(R.string.focustest_title), offer.questions.toInt(), offer.minutes.toInt())

/** One of the two lengths: the minutes say its size, and the full one's line what it adds. */
@Composable
private fun choiceCard(offer: FocusTestLengthOffer): OfferCard {
    val card = testCard(offer.length.row, stringResource(lengthName(offer.length)), questions = null, offer.minutes.toInt())
    return if (offer.length == PlacementLength.WHOLE_COURSE) card.copy(line = stringResource(R.string.focustest_full_line)) else card
}

@StringRes
private fun lengthName(length: PlacementLength): Int =
    if (length == PlacementLength.WHOLE_COURSE) R.string.focustest_full else R.string.focustest_quick

private val PlacementLength.row get() = if (this == PlacementLength.WHOLE_COURSE) TestRow.WholeCourse else TestRow.Quick

/** A sitting with nothing more to ask that isn't closed yet: the learner came back to it, or closing it failed. */
@Composable
internal fun ColumnScope.FocusTestEnded(
    pending: Boolean,
    failed: Boolean,
    onFinish: () -> Unit,
) {
    SetupContent {
        TestHeader(stringResource(R.string.focustest_answers_saved_title))
        OnboardingActions {
            FinishFailed(failed)
            Button(busy = pending, onClick = onFinish, modifier = Modifier.fillMaxWidth()) {
                Text(stringResource(R.string.focustest_see_my_result))
            }
        }
    }
}
