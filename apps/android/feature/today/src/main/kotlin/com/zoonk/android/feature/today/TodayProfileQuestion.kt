package com.zoonk.android.feature.today

import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import com.zoonk.android.R
import com.zoonk.android.feature.profile.profileQuestionTitle
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.NoticeListRow
import com.zoonk.android.ui.components.bleed
import com.zoonk.api.models.ProfileQuestion
import com.zoonk.api.models.Today

/** These change how every lesson is written; the rest pick what its examples are about. */
private val LESSON_QUESTIONS = setOf(ProfileQuestion.ADDRESS_FORM, ProfileQuestion.CONDITIONS, ProfileQuestion.LEARNING_SUPPORT)

/** Main's `TodayProfileQuestion`: About you's next question, last in the notice slot; it opens with Skip. */
@Composable
internal fun TodayProfileQuestionRow(
    question: Today.ProfileQuestion,
    state: TodayNoticeState,
    modifier: Modifier = Modifier,
) {
    val id = ProfileQuestion.entries.find { it.value == question.value } ?: return
    NoticeListRow(modifier) { rowModifier ->
        ListRow(
            headline = { Text(profileQuestionTitle(id)) },
            modifier = rowModifier.bleed(LIST_ITEM_INSET),
            onClick = { state.navigate(AppRoute.ProfileQuestionEdit(id.value, fromToday = true)) },
            leading = { MarkIcon(R.drawable.ic_person) },
            supporting = {
                Text(
                    stringResource(
                        if (id in
                            LESSON_QUESTIONS
                        ) {
                            R.string.today_profile_for_lessons
                        } else {
                            R.string.today_profile_for_examples
                        },
                    ),
                )
            },
        )
    }
}
