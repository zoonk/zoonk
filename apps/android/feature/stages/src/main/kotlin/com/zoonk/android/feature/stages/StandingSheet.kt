package com.zoonk.android.feature.stages

import androidx.compose.runtime.Composable
import com.zoonk.android.feature.session.PathStop
import com.zoonk.android.ui.components.TitledSheet
import com.zoonk.api.models.PathSyllabusSubject
import com.zoonk.api.models.PlanPlacementTest

@Composable
internal fun StandingSheet(
    page: PlanPageState,
    standing: Standing,
    next: PathStop?,
    subjects: List<PathSyllabusSubject>,
    links: PlanLinks,
    close: () -> Unit,
) {
    TitledSheet(standingTitle(standing), onDismiss = close) {
        when (standing) {
            is Standing.Language -> {
                val test = page.plan.placementTest as? PlanPlacementTest.PlanPlacementTestLanguageValue
                val result = test?.value?.result
                if (standing.progress.level == null && result == null && test?.isShown() == true) {
                    PlanPlacementTestRow(test, page.goal.targetLanguage) { links.placementTest(true) }
                }
                LanguageDetails(standing, links, result?.ranges.orEmpty())
            }

            else -> {
                PreparationDetails(
                    standing,
                    next,
                    subjects,
                    onOpenLearn = links::learn,
                    onOpenSubject = links::subject,
                )
            }
        }
    }
}
