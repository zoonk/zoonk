package com.zoonk.android.feature.collection

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.characters.BuddyExpression
import com.zoonk.android.ui.characters.BuddyLook
import com.zoonk.android.ui.characters.ChallengeMedal
import com.zoonk.android.ui.characters.GlassesTone
import com.zoonk.android.ui.characters.MedalTier
import com.zoonk.android.ui.characters.StandingBuddy
import com.zoonk.android.ui.characters.howToEarn
import com.zoonk.android.ui.characters.label
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.InlineFailure
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.Meter
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.Readout
import com.zoonk.android.ui.components.TitledSheet
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatMomentDay
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.ChallengeWin
import com.zoonk.api.models.ChallengeWinsTrophy
import com.zoonk.api.models.CollectionGlasses
import kotlinx.coroutines.launch

/**
 * Main's `GlassesPreviewSheet`: a pair still to earn, tried on by the learner's own buddy, with how to
 * earn it, how far a counted one has come, and the feature's own start. A paid feature looks like any
 * other: its gate shows only when the learner tries it.
 */
@Composable
internal fun PairSheet(
    pair: CollectionGlasses,
    look: BuddyLook,
    buddyName: String,
    vm: CollectionViewModel,
    onOpen: (AppRoute) -> Unit,
    onDismiss: () -> Unit,
) {
    val glasses = pair.pair
    val door = pair.door

    VisitOf(vm.pairSheet)
    ActOn(vm.opened) { route ->
        onDismiss()
        onOpen(route)
    }

    TitledSheet(
        title = stringResource(glasses.label),
        onDismiss = onDismiss,
        footer =
            door?.let {
                {
                    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        if (vm.openFailed) InlineFailure(stringResource(R.string.collection_open_failed))
                        Button(
                            onClick = {
                                when (door) {
                                    is PairDoor.Block -> {
                                        vm.openBlock(door.blockId)
                                    }

                                    is PairDoor.Page -> {
                                        onDismiss()
                                        onOpen(door.route)
                                    }
                                }
                            },
                            modifier = Modifier.fillMaxWidth(),
                            busy = vm.isOpening,
                            size = ButtonSize.Large,
                        ) {
                            Text(glassesAction(glasses, buddyName))
                        }
                    }
                }
            },
    ) {
        Text(
            stringResource(glasses.howToEarn, buddyName),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.bodyLarge,
        )
        Column(
            Modifier.fillMaxWidth(),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(24.dp),
        ) {
            StandingBuddy(look.copy(glasses = glasses), SHEET_BUDDY_HEIGHT, expression = BuddyExpression.Happy)
            pairProgress(pair)?.let { progress ->
                Column(
                    Modifier.fillMaxWidth(),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Meter(progress.share, Modifier.widthIn(max = 240.dp))
                    Text(
                        progress.words,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        style = MaterialTheme.zoonkType.data.withTabularFigures(),
                        textAlign = TextAlign.Center,
                    )
                }
            }
        }
    }
}

/** Main's `TrophySheet`: the medal at the tier reached, how many wins, the way to the next rim, every win. */
@Composable
internal fun TrophySheet(
    trophy: ChallengeWinsTrophy,
    app: AppContainer,
    vm: CollectionViewModel,
    onDismiss: () -> Unit,
) {
    val wins by app.collection.wins.collectShown()
    val page = wins.value
    val locale = currentLocale()

    TitledSheet(title = stringResource(R.string.collection_challenge_wins), onDismiss = onDismiss) {
        Column(
            Modifier.fillMaxWidth(),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(24.dp),
        ) {
            Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(8.dp)) {
                ChallengeMedal(MedalTier.of(trophy.tier.value), Modifier.size(96.dp))
                Readout(formatNumber(trophy.count.toDouble(), locale), style = MaterialTheme.typography.displayMedium)
            }
            TrophyLadder(trophy.count)
        }
        if (page != null) {
            Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
                Column(Modifier.bleed(LIST_ITEM_INSET)) {
                    page.wins.forEachIndexed { index, win ->
                        if (index > 0) ListDivider()
                        WinRow(win)
                    }
                }
                if (page.nextCursor != null) {
                    if (vm.winsFailed) {
                        Text(
                            stringResource(R.string.collection_more_wins_failed),
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            style = MaterialTheme.typography.bodyMedium,
                        )
                    }
                    OutlinedButton(onClick = vm::showEarlierWins, busy = vm.loadingWins, size = ButtonSize.Small) {
                        Text(stringResource(R.string.collection_show_earlier_wins))
                    }
                }
            }
        } else if (wins is LoadState.Failed) {
            val scope = rememberCoroutineScope()
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text(
                    stringResource(R.string.collection_wins_failed),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.bodyMedium,
                )
                OutlinedButton(onClick = { scope.launch { app.collection.wins.refresh() } }, size = ButtonSize.Small) {
                    Text(stringResource(R.string.load_failed_try_again))
                }
            }
        }
    }
}

/** Each tier's medal joined to the next by a meter of the wins between them; one not reached yet is an outline over its number. */
@Composable
private fun TrophyLadder(count: Long) {
    val locale = currentLocale()

    Row(Modifier.widthIn(max = 320.dp).fillMaxWidth(), verticalAlignment = Alignment.Top) {
        MedalTier.entries.forEachIndexed { index, tier ->
            if (index > 0) {
                val previous = MedalTier.entries[index - 1].at
                val share = (count - previous).toFloat() / (tier.at - previous).coerceAtLeast(1)
                Meter(share, Modifier.weight(1f).padding(horizontal = 8.dp).padding(top = LADDER_MEDAL / 2 - 3.dp))
            }
            val reached = count >= tier.at
            val needed = pluralStringResource(R.plurals.collection_wins_needed, tier.at.toInt(), formatNumber(tier.at.toDouble(), locale))
            Column(
                Modifier.semantics(mergeDescendants = true) { if (!reached) contentDescription = needed },
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(4.dp),
            ) {
                ChallengeMedal(tier, Modifier.size(LADDER_MEDAL), tone = if (reached) GlassesTone.Color else GlassesTone.Outline)
                Box(Modifier.height(16.dp).clearAndSetSemantics {}, contentAlignment = Alignment.Center) {
                    if (!reached) {
                        Text(
                            formatNumber(tier.at.toDouble(), locale),
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            style = MaterialTheme.zoonkType.data.withTabularFigures(),
                        )
                    }
                }
            }
        }
    }
}

/** A win's row: the fight's title, else its kind, else the day alone. */
@Composable
private fun WinRow(win: ChallengeWin) {
    val date = formatMomentDay(win.earnedAt, currentLocale())
    val name = win.title ?: winKindName(win.kind)

    ListRow(
        headline = { Text(name ?: date) },
        meta =
            name?.let {
                {
                    Text(
                        date,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        style = MaterialTheme.zoonkType.data.withTabularFigures(),
                    )
                }
            },
    )
}

private val SHEET_BUDDY_HEIGHT = 176.dp
private val LADDER_MEDAL = 32.dp
