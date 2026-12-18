package com.zoonk.android.feature.settings

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.plan.WorldRecordDots
import com.zoonk.android.feature.player.model.Situation
import com.zoonk.android.feature.player.model.format
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.AppTab
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.android.ui.components.NotFoundMessage
import com.zoonk.android.ui.components.PageHeader
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.api.models.SituationUnit
import com.zoonk.api.models.SituationWorld
import kotlinx.coroutines.launch
import kotlin.math.abs

@Composable
internal fun WorldScreen(
    id: String,
    app: AppContainer,
    navigator: AppNavigator,
) {
    val summary by app.learnerSummary.summary.collectShown()
    val goal = summary.value?.goals?.find { it.id == summary.value?.activeGoalId }
    val scope = rememberCoroutineScope()
    val store = app.studySettings
    val resource = goal?.let { store.worlds[it.id] }
    val state = resource?.collectShown()?.value
    val world = state?.value?.worlds?.firstOrNull { it.worldId == id }
    var saving by remember(goal, id) { mutableStateOf(false) }
    ProfilePage(
        navigator,
        world?.title ?: stringResource(R.string.situation_world),
        bar =
            if (world == null) {
                null
            } else {
                (
                    {
                        Button(onClick = {
                            navigator.showRoot(AppTab.Today)
                        }, modifier = Modifier.fillMaxWidth()) { Text(stringResource(R.string.situation_continue)) }
                    }
                )
            },
    ) {
        when {
            goal != null && world != null -> {
                PageHeader(world.title, goal.displayName, Modifier.padding(horizontal = LIST_ITEM_INSET))
                WorldDetails(world, navigator)
                if (world.decisions.isNotEmpty() || world.dropped.isNotEmpty()) {
                    Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
                        TextButton(onClick = {
                            saving = true
                            scope.launch {
                                if (store.restart(goal.id, id) is MutationResult.Failed) {
                                    app.snackbars.show(R.string.settings_preferences_save_failed)
                                }
                                saving = false
                            }
                        }, busy = saving, leadingIcon = {
                            ButtonIcon(
                                R.drawable.ic_replay,
                            )
                        }) { Text(stringResource(R.string.situation_restart)) }
                    }
                }
            }

            summary is LoadState.Failed || state is LoadState.Failed -> {
                LoadFailedMessage(onRetry = {
                    scope.launch {
                        (
                            resource
                                ?: app.learnerSummary.summary
                        ).refresh()
                    }
                })
            }

            state is LoadState.Loaded || (goal == null && summary is LoadState.Loaded) -> {
                NotFoundMessage(onGoHome = { navigator.showRoot(AppTab.Today) })
            }

            else -> {
                PageLoading()
            }
        }
    }
}

/** Each row says what it is, so a section's title is for screen readers only (main's world screen). */
@Composable
private fun ReaderHeading(title: String) {
    Spacer(
        Modifier.size(1.dp).clearAndSetSemantics {
            heading()
            contentDescription = title
        },
    )
}

@Composable
private fun WorldDetails(
    world: SituationWorld,
    navigator: AppNavigator,
) {
    val locale = currentLocale()

    fun amount(
        unit: SituationUnit,
        value: Double,
    ): String {
        val measure =
            when (unit) {
                is SituationUnit.SituationUnitMoneyValue -> {
                    Situation.Measure("money", unit.value.currency, unit.value.minorDigits.toInt())
                }

                is SituationUnit.SituationUnitMeasureValue -> {
                    Situation.Measure(
                        "measure",
                        symbol = unit.value.symbol,
                        decimals = unit.value.decimals.toInt(),
                    )
                }

                else -> {
                    Situation.Measure("count")
                }
            }
        return measure.format(value, locale)
    }
    if (world.pending.isNotEmpty() || world.propertyValues.isNotEmpty()) {
        ReaderHeading(stringResource(R.string.situation_carried))
        Column {
            world.pending.forEach { record ->
                ListRow(headline = { Text(record.label) }, meta = {
                    Row(horizontalArrangement = Arrangement.spacedBy(16.dp), verticalAlignment = Alignment.CenterVertically) {
                        WorldRecordDots(record)
                        Text(amount(record.unit, abs(record.amount)))
                    }
                })
            }
            world.propertyValues.forEach { held ->
                ListRow(headline = { Text(held.label) }, meta = { Text(amount(held.unit, held.value)) })
            }
        }
    }
    if (world.rules.isNotEmpty()) {
        ReaderHeading(stringResource(R.string.situation_rules))
        Column {
            world.rules.forEach { rule ->
                val sentence =
                    listOfNotNull(
                        rule.beforeTrigger,
                        rule.triggerLabel + ",",
                        rule.beforeAction,
                        rule.actionLabel,
                        amount(rule.unit, rule.value),
                        rule.afterAmount,
                    ).filter {
                        it.isNotEmpty()
                    }.joinToString(" ")
                ListRow(headline = { Text(sentence) })
            }
        }
    }
    if (world.decisions.isNotEmpty() || world.dropped.isNotEmpty()) {
        ReaderHeading(stringResource(R.string.situation_decisions))
        Column {
            world.dropped.forEach { lesson ->
                val muted = MaterialTheme.colorScheme.onSurfaceVariant
                ListRow(
                    headline = { Text(lesson.lessonTitle, color = muted) },
                    onClick = { navigator.open(AppRoute.Lesson(lesson.lessonId.toString(), replay = lesson.stepId.toString())) },
                    chevron = false,
                    meta = {
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                            Icon(painterResource(R.drawable.ic_replay), null, Modifier.size(20.dp), tint = muted)
                            Text(stringResource(R.string.situation_replay), color = muted, style = MaterialTheme.typography.bodyMedium)
                        }
                    },
                )
            }
            world.decisions.forEach { decision ->
                ListRow(
                    headline = { Text(stringResource(R.string.situation_decision, decision.label, decision.turn)) },
                    onClick = { navigator.open(AppRoute.Lesson(decision.lessonId.toString(), replay = decision.stepId.toString())) },
                    trailing = {
                        Icon(
                            painterResource(R.drawable.ic_replay),
                            null,
                            Modifier.size(20.dp),
                            tint = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    },
                )
            }
        }
    }
}
