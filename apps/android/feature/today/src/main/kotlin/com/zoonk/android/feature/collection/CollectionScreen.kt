package com.zoonk.android.feature.collection

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.LineBreak
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.collectShown
import com.zoonk.android.feature.buddy.look
import com.zoonk.android.feature.session.StopStart
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.AppTab
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.OnVisitEnd
import com.zoonk.android.ui.characters.BuddyExpression
import com.zoonk.android.ui.characters.BuddyGlasses
import com.zoonk.android.ui.characters.BuddyGlassesMark
import com.zoonk.android.ui.characters.BuddyLook
import com.zoonk.android.ui.characters.ChallengeMedal
import com.zoonk.android.ui.characters.GlassesTone
import com.zoonk.android.ui.characters.MedalTier
import com.zoonk.android.ui.characters.StandingBuddy
import com.zoonk.android.ui.characters.buddyName
import com.zoonk.android.ui.characters.label
import com.zoonk.android.ui.components.InlineFailure
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.Readout
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.dashedBorder
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.scaffold.BeforeFold
import com.zoonk.android.ui.scaffold.DETAIL_PAGE_WIDTH
import com.zoonk.android.ui.scaffold.PageScaffold
import com.zoonk.android.ui.scaffold.ResourceScaffold
import com.zoonk.android.ui.scaffold.centeredColumn
import com.zoonk.android.ui.scaffold.pagePadding
import com.zoonk.android.ui.scaffold.pageTitle
import com.zoonk.api.models.BuddyStatus
import com.zoonk.api.models.ChallengeWinsTrophy
import com.zoonk.api.models.CollectionGlasses
import com.zoonk.api.models.MilestoneList
import kotlinx.coroutines.launch

/** What the page draws: the learner's collection on their own buddy. */
internal class CollectionView(
    val collection: MilestoneList,
    val status: BuddyStatus,
)

/**
 * Main's `/collection`: the buddy wearing its pair, the Challenge wins medal beside it once there's a win,
 * every pair the learner owns or can earn, and the one to go for next.
 */
@Composable
fun CollectionScreen(
    app: AppContainer,
    navigator: AppNavigator,
) {
    val vm =
        viewModel {
            CollectionViewModel(app.collection) { stop ->
                when (val started = app.goalStops.start(stop)) {
                    // A stop that changed meanwhile leads to Today, which draws what's next.
                    is MutationResult.Done -> MutationResult.Done((started.value as? StopStart.Open)?.route ?: AppRoute.Today)

                    is MutationResult.Failed -> started

                    MutationResult.Obsolete -> MutationResult.Obsolete
                }
            }
        }
    val collection by app.collection.collection.collectShown()
    val status by app.buddy.status.collectShown()
    val scope = rememberCoroutineScope()

    OnVisitEnd(vm, onEnd = vm::endVisit)
    ActOn(vm.wearFailed) { app.snackbars.show(R.string.collection_save_failed) }

    ResourceScaffold(
        state = shown(collection, status),
        onBack = { navigator.back() },
        onRetry = {
            scope.launch {
                if (collection is LoadState.Failed) app.collection.collection.refresh()
                if (status is LoadState.Failed) app.buddy.status.refresh()
            }
        },
        onGoHome = { navigator.showRoot(AppTab.Today) },
    ) { view ->
        CollectionPage(view, vm, app, navigator)
    }
}

private fun shown(
    collection: LoadState<MilestoneList>,
    status: LoadState<BuddyStatus>,
): LoadState<CollectionView> =
    when {
        collection is LoadState.Loaded && status is LoadState.Loaded -> LoadState.Loaded(CollectionView(collection.value, status.value))
        collection is LoadState.Failed -> collection
        status is LoadState.Failed -> status
        collection == LoadState.Empty || status == LoadState.Empty -> LoadState.Empty
        else -> LoadState.Loading
    }

@Composable
private fun CollectionPage(
    view: CollectionView,
    vm: CollectionViewModel,
    app: AppContainer,
    navigator: AppNavigator,
) {
    val collection = view.collection
    val worn = BuddyGlasses.of(collection.worn.value)
    val look = view.status.look().copy(glasses = worn)
    val name = buddyName(look.kind, view.status.buddy.name)
    val pairs = collection.glasses.filter { it.glasses != CollectionGlasses.Glasses.UNKNOWN_DEFAULT_OPEN_API }
    val next = pairs.firstOrNull { it.glasses.value == collection.next?.value && !it.owned }
    var previewing by rememberSaveable { mutableStateOf<String?>(null) }
    var trophyOpen by rememberSaveable { mutableStateOf(false) }
    val title = stringResource(R.string.collection_title)

    PageScaffold(
        onBack = { navigator.back() },
        title = { Text(title, maxLines = 1, overflow = TextOverflow.Ellipsis) },
        columnWidth = DETAIL_PAGE_WIDTH,
    ) { padding ->
        Box(Modifier.fillMaxSize().padding(padding)) {
            BeforeFold { beforeFold ->
                Column(
                    beforeFold.centeredColumn(DETAIL_PAGE_WIDTH).verticalScroll(rememberScrollState()).padding(pagePadding()),
                    verticalArrangement = Arrangement.spacedBy(32.dp),
                ) {
                    Text(title, Modifier.pageTitle(), style = MaterialTheme.typography.headlineMedium)
                    CollectionHero(look, collection.trophy) { trophyOpen = true }
                    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        SectionHeader(stringResource(R.string.buddy_glasses))
                        GlassesGrid(
                            pairs,
                            worn,
                            onWear = vm::wear,
                            onPreview = { previewing = it.glasses.value },
                        )
                    }
                    next?.let { pair -> NextRow(pair, name, vm, onOpen = navigator::open) }
                }
            }
        }
    }

    pairs.firstOrNull { it.glasses.value == previewing }?.let { pair ->
        PairSheet(pair, look, name, vm, onOpen = navigator::open, onDismiss = { previewing = null })
    }
    collection.trophy?.takeIf { trophyOpen }?.let { trophy ->
        TrophySheet(trophy, app, vm, onDismiss = { trophyOpen = false })
    }
}

/**
 * Main's `NextRow`: one pair to go for next, as the action that earns it, opening the feature by the same
 * door its sheet's start does. Trying the pair on stays on its tile.
 */
@Composable
private fun NextRow(
    pair: CollectionGlasses,
    buddyName: String,
    vm: CollectionViewModel,
    onOpen: (AppRoute) -> Unit,
) {
    val door = pair.door ?: return

    ActOn(vm.nextOpened) { route -> onOpen(route) }

    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        ListRow(
            headline = { Text(glassesAction(pair.pair, buddyName)) },
            modifier = Modifier.bleed(LIST_ITEM_INSET),
            onClick = {
                when (door) {
                    is PairDoor.Stop -> vm.openNextStop(door.stop)
                    is PairDoor.Page -> onOpen(door.route)
                }
            },
            leading = { BuddyGlassesMark(pair.pair, Modifier.width(40.dp), tone = GlassesTone.Outline) },
        )
        if (vm.nextOpenFailed) InlineFailure(stringResource(R.string.collection_open_failed))
    }
}

/** The buddy wearing its pair, and beside it, smaller, once there's a win, the medal and the wins, opening the trophy. */
@Composable
private fun CollectionHero(
    look: BuddyLook,
    trophy: ChallengeWinsTrophy?,
    onTrophy: () -> Unit,
) {
    if (trophy == null) {
        Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
            StandingBuddy(look, HERO_HEIGHT, expression = BuddyExpression.Happy)
        }
        return
    }
    // Two equal halves, so a long label wraps in its own and the buddy keeps the middle of its.
    Row(
        Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(24.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(Modifier.weight(1f), contentAlignment = Alignment.Center) {
            StandingBuddy(look, HERO_HEIGHT, expression = BuddyExpression.Happy)
        }
        Box(Modifier.weight(1f), contentAlignment = Alignment.Center) { TrophyButton(trophy, onTrophy) }
    }
}

@Composable
private fun TrophyButton(
    trophy: ChallengeWinsTrophy,
    onOpen: () -> Unit,
) {
    Column(
        Modifier
            .clip(MaterialTheme.shapes.large)
            .clickable(role = Role.Button, onClick = onOpen)
            .padding(horizontal = 12.dp, vertical = 8.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        ChallengeMedal(MedalTier.of(trophy.tier.value), Modifier.padding(bottom = 4.dp).size(40.dp))
        Readout(formatNumber(trophy.count.toDouble(), currentLocale()), style = MaterialTheme.typography.headlineSmall)
        Text(
            stringResource(R.string.collection_challenge_wins),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.bodyMedium.copy(lineBreak = LineBreak.Heading),
            textAlign = TextAlign.Center,
        )
    }
}

/** Four pairs a row on a phone and six where the column is wider, as main's grid. */
@Composable
private fun GlassesGrid(
    pairs: List<CollectionGlasses>,
    worn: BuddyGlasses,
    onWear: (BuddyGlasses) -> Unit,
    onPreview: (CollectionGlasses) -> Unit,
) {
    BoxWithConstraints(Modifier.fillMaxWidth()) {
        val columns = if (maxWidth >= WIDE_GRID) 6 else 4
        Column(verticalArrangement = Arrangement.spacedBy(TILE_GAP)) {
            pairs.chunked(columns).forEach { row ->
                Row(horizontalArrangement = Arrangement.spacedBy(TILE_GAP)) {
                    row.forEach { pair ->
                        val glasses = pair.pair
                        GlassesTile(
                            pair,
                            worn = glasses == worn,
                            modifier = Modifier.weight(1f),
                            onWear = { onWear(glasses) },
                            onPreview = { onPreview(pair) },
                        )
                    }
                    repeat(columns - row.size) { Spacer(Modifier.weight(1f)) }
                }
            }
        }
    }
}

/**
 * An owned pair in its colors on a tint, ringed in ink while the buddy wears it, and worn at once on
 * a tap; a pair still to earn as an outline on a dashed edge, opening its sheet.
 */
@Composable
private fun GlassesTile(
    pair: CollectionGlasses,
    worn: Boolean,
    modifier: Modifier,
    onWear: () -> Unit,
    onPreview: () -> Unit,
) {
    val shape = MaterialTheme.shapes.large
    val name = stringResource(pair.pair.label)

    if (!pair.owned) {
        val preview = stringResource(R.string.collection_preview, name)
        Box(
            modifier
                .aspectRatio(1f)
                .clip(shape)
                .dashedBorder(1.dp, MaterialTheme.colorScheme.outline, shape)
                .clickable(role = Role.Button, onClick = onPreview)
                .semantics { contentDescription = preview },
            contentAlignment = Alignment.Center,
        ) {
            BuddyGlassesMark(pair.pair, Modifier.fillMaxWidth(MARK_SHARE), tone = GlassesTone.Outline)
        }
        return
    }

    Box(
        modifier
            .aspectRatio(1f)
            .clip(shape)
            .background(MaterialTheme.colorScheme.surfaceVariant)
            .then(if (worn) Modifier.border(2.dp, MaterialTheme.colorScheme.onSurface, shape) else Modifier)
            .selectable(selected = worn, role = Role.RadioButton) { if (!worn) onWear() }
            .semantics { contentDescription = name },
        contentAlignment = Alignment.Center,
    ) {
        BuddyGlassesMark(pair.pair, Modifier.fillMaxWidth(MARK_SHARE))
        if (worn) WornMark(Modifier.align(Alignment.TopEnd))
    }
}

/** Main's `WornMark`: the pair the buddy wears, an ink check in the tile's corner, never mistaken for keyboard focus. */
@Composable
private fun WornMark(modifier: Modifier) {
    Box(
        modifier
            .padding(8.dp)
            .size(20.dp)
            .clip(CircleShape)
            .background(MaterialTheme.colorScheme.onSurface),
        contentAlignment = Alignment.Center,
    ) {
        Icon(
            painterResource(R.drawable.ic_check),
            contentDescription = null,
            modifier = Modifier.size(14.dp),
            tint = MaterialTheme.colorScheme.surface,
        )
    }
}

private val HERO_HEIGHT = 176.dp
private val TILE_GAP = 12.dp
private val WIDE_GRID = 560.dp
private const val MARK_SHARE = 0.6f
