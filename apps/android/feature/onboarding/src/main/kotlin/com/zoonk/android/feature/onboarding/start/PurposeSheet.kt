package com.zoonk.android.feature.onboarding.start

import androidx.annotation.StringRes
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import com.zoonk.android.R
import com.zoonk.android.feature.onboarding.Choice
import com.zoonk.android.feature.onboarding.SavingChoiceList
import com.zoonk.android.ui.components.TitledSheet

/** Main's `GoalPurpose`: what a learn goal is for, which shapes how its plan goes. */
enum class GoalPurpose(
    val value: String,
    @param:StringRes val label: Int,
    @param:StringRes val description: Int? = null,
) {
    Overview("overview", R.string.onboarding_purpose_overview, R.string.onboarding_purpose_overview_description),
    Deep("deep", R.string.onboarding_purpose_deep, R.string.onboarding_purpose_deep_description),
    Work("work", R.string.onboarding_purpose_work),
    CareerChange("careerChange", R.string.onboarding_purpose_career_change, R.string.onboarding_purpose_career_change_description),
    Refresh("refresh", R.string.onboarding_purpose_refresh, R.string.onboarding_purpose_refresh_description),
    Interview("interview", R.string.onboarding_purpose_interview),
    Competition("competition", R.string.onboarding_purpose_competition),
    Teaching("teaching", R.string.onboarding_purpose_teaching),
    ;

    companion object {
        fun read(value: String?): GoalPurpose? = entries.firstOrNull { it.value == value }
    }
}

/** Main's `PurposePicker`: a pick saves at once, and the learner's own purpose closes it. */
@Composable
internal fun PurposeSheet(
    value: String,
    onDismiss: () -> Unit,
    onPick: (String) -> Unit,
    pending: Boolean = false,
    failed: Boolean = false,
) {
    val title = stringResource(R.string.onboarding_purpose_title)
    TitledSheet(title = title, onDismiss = onDismiss) {
        SavingChoiceList(
            choices =
                GoalPurpose.entries.map {
                    Choice(
                        it.value,
                        stringResource(it.label),
                        it.description?.let { id ->
                            stringResource(id)
                        },
                    )
                },
            value = value.ifEmpty { null },
            label = title,
            pending = pending,
            onDismiss = onDismiss,
            onPick = onPick,
        )
        if (failed) Text(stringResource(R.string.onboarding_save_failed), color = MaterialTheme.colorScheme.error)
    }
}
