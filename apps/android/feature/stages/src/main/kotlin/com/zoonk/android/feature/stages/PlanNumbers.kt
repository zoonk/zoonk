package com.zoonk.android.feature.stages

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import com.zoonk.android.R
import com.zoonk.android.feature.language.CanDoList
import com.zoonk.android.feature.language.SkillLevelsCard
import com.zoonk.android.feature.speaking.SpeakingMockCard
import com.zoonk.android.feature.speaking.SpeakingPracticeRow
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.api.models.LanguageLevelTestResultResultRangesValue

@Composable
internal fun standingTitle(standing: Standing) =
    when (standing) {
        is Standing.Preparation -> {
            stringResource(R.string.plan_your_preparation)
        }

        is Standing.Progress, is Standing.Language -> {
            stringResource(R.string.plan_your_progress)
        }
    }

@Composable
internal fun LanguageDetails(
    standing: Standing.Language,
    links: PlanLinks,
    ranges: Map<String, LanguageLevelTestResultResultRangesValue> = emptyMap(),
) {
    val language = standing.progress
    SectionHeader(
        stringResource(R.string.language_lesson_level),
        detail =
            language.level?.label ?: stringResource(R.string.stats_not_yet),
    )
    SkillLevelsCard(language, ranges)
    CanDoList(language.canDo)
    if (language.speaking != null) SpeakingPracticeRow(onOpen = links::speaking, modifier = Modifier.bleed(LIST_ITEM_INSET))
    language.speakingMock?.let { exam ->
        SpeakingMockCard(exam, language.goal.id, language.speakingMockPaused, open = links::open)
    }
}
