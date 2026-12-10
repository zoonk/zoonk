package com.zoonk.android.feature.mindmaps

import android.content.ClipData
import android.content.Intent
import android.os.Build
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.ClipEntry
import androidx.compose.ui.platform.LocalClipboard
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.Resource
import com.zoonk.android.data.collectShown
import com.zoonk.android.feature.player.LessonTitle
import com.zoonk.android.navigation.AppLink
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.TaskNotFound
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.AlertDialog
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.DropdownMenu
import com.zoonk.android.ui.components.Limit
import com.zoonk.android.ui.components.LimitSubject
import com.zoonk.android.ui.components.LimitTier
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.android.ui.components.LocalPrivatePictures
import com.zoonk.android.ui.components.MoreButton
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.components.TitledSheet
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.scaffold.BeforeFold
import com.zoonk.android.ui.scaffold.DETAIL_PAGE_WIDTH
import com.zoonk.android.ui.scaffold.TaskScaffold
import com.zoonk.android.ui.scaffold.pagePadding
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.api.models.NearMindMap
import com.zoonk.api.models.OwnMindMap
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.util.UUID
import kotlin.time.Duration.Companion.seconds

/**
 * One of the learner's maps at its own address: the wait while it's read and drawn, then the map, in one place. The
 * outline shows as soon as it's written and the picture only once it passed its check, in a square held from the first
 * frame; a map that wasn't drawn offers the closest ones.
 */
@Composable
fun OwnMindMapScreen(
    route: AppRoute.OwnMindMap,
    app: AppContainer,
    navigator: AppNavigator,
) {
    val host = mindMapsHost(app)
    val id = remember(route.mindMapId) { runCatching { UUID.fromString(route.mindMapId) }.getOrNull() }
    if (host == null || id == null) {
        TaskNotFound(navigator)
        return
    }
    val close: () -> Unit = { navigator.closeTask() }
    val resource = app.ownMindMaps.map[id]
    val state by resource.collectShown()
    val scope = rememberCoroutineScope()
    val files = LocalContext.current.applicationContext.contentResolver
    val vm =
        viewModel(key = "own-mind-map-$id-${host.session.localId}") {
            OwnMindMapViewModel(app.ownMindMaps, app.mindMaps, host.session, id, { app.sessions.current }, files::openOutputStream)
        }
    val maker = rememberMindMapMaker(app)
    val context = LocalContext.current
    val language = currentLocale().language

    VisitOf(vm.visit)
    ActOn(vm.outcome) { outcome ->
        when (outcome) {
            is OwnMapOutcome.Shared -> {
                outcome.slug?.let { context.shareLink(AppLink.webUrl("/map/$it", language)) }
            }

            OwnMapOutcome.Deleted -> {
                close()
            }

            OwnMapOutcome.Failed -> {
                app.snackbars.show(R.string.mindmaps_write_failed)
            }
        }
    }
    ActOn(vm.pictureSaved) { app.snackbars.show(if (it == PictureSave.Saved) R.string.mindmaps_saved else R.string.mindmaps_save_failed) }

    when (val shown = state) {
        is LoadState.Loaded -> {
            val map = shown.value
            FollowWhileDrawn(resource, map.onItsWay)
            CompositionLocalProvider(LocalPrivatePictures provides host.pictures) {
                OwnMindMapPage(
                    map = map,
                    state = OwnMapState(isGuest = host.tier() == LimitTier.Guest, cap = host.cap(), busy = vm.busy, sharing = vm.isSharing),
                    actions =
                        OwnMapActions(
                            close = close,
                            navigate = navigator::open,
                            share = { vm.share(map.visibility == OwnMindMap.Visibility.PUBLIC, map.shareCode) },
                            closeShare = vm::closeShare,
                            stopSharing = vm::stopSharing,
                            delete = vm::delete,
                            savePicture = vm::savePicture,
                            copied = {
                                if (Build.VERSION.SDK_INT <
                                    Build.VERSION_CODES.TIRAMISU
                                ) {
                                    app.snackbars.show(R.string.mindmaps_link_copied)
                                }
                            },
                        ),
                    maker = { modifier -> MindMapMaker(maker, app.onboarding.sources, navigator::open, modifier) },
                    prefill = maker::prefill,
                )
            }
        }

        is LoadState.Failed -> {
            if (shown.error == ApiError.NotFound) {
                TaskNotFound(navigator)
            } else {
                TaskScaffold(onClose = close) { LoadFailedMessage(onRetry = { scope.launch { resource.refresh() } }, Modifier.padding(it)) }
            }
        }

        LoadState.Empty -> {
            TaskNotFound(navigator)
        }

        LoadState.Idle, LoadState.Loading -> {
            TaskScaffold(onClose = close) { PageLoading(Modifier.padding(it), MaterialTheme.colorScheme.tertiary) }
        }
    }
}

/** The API's pace for a map on its way: read it again every 3 seconds while the screen is started. */
@Composable
private fun FollowWhileDrawn(
    resource: Resource<OwnMindMap>,
    onItsWay: Boolean,
) {
    if (!onItsWay) return
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    LaunchedEffect(resource, lifecycle) {
        lifecycle.repeatOnLifecycle(Lifecycle.State.STARTED) {
            while (true) {
                delay(3.seconds)
                resource.refresh()
            }
        }
    }
}

internal data class OwnMapState(
    val isGuest: Boolean = false,
    /** What stops a new map now, for a learner whose maps are used up. */
    val cap: Limit? = null,
    val busy: Boolean = false,
    val sharing: Boolean = false,
)

internal data class OwnMapActions(
    val close: () -> Unit,
    val navigate: (AppRoute) -> Unit,
    val share: () -> Unit = {},
    val closeShare: () -> Unit = {},
    val stopSharing: () -> Unit = {},
    val delete: () -> Unit = {},
    val savePicture: (url: String, to: android.net.Uri) -> Unit = { _, _ -> },
    val copied: () -> Unit = {},
)

/** The map's page, by what became of the request: on its way and ready share one layout; the rest say why there's no map. */
@Composable
internal fun OwnMindMapPage(
    map: OwnMindMap,
    state: OwnMapState,
    actions: OwnMapActions,
    maker: @Composable (Modifier) -> Unit,
    prefill: (String) -> Unit = {},
) {
    var zoomed by rememberSaveable { mutableStateOf(false) }
    var deleting by rememberSaveable { mutableStateOf(false) }
    val outline = map.outline
    val image = map.image
    val title = map.title ?: map.words ?: stringResource(R.string.mindmaps_your_map)
    val save = image?.let { rememberSavePicture(actions.savePicture, it, title) }

    if (zoomed && outline != null) {
        BackHandler { zoomed = false }
        MindMapViewer(ViewedMap(title, image, outline), onClose = { zoomed = false }, onSave = save)
        return
    }

    val made = map.status == OwnMindMap.Status.READY || map.onItsWay
    TaskScaffold(
        onClose = actions.close,
        // A request that made no map shows the learner's words in the page, not over it.
        title = { if (made) LessonTitle(title) },
        actions = { if (made && !map.onItsWay) MapMenu(map, actions, onDelete = { deleting = true }) },
    ) { padding ->
        Box(Modifier.fillMaxSize().padding(padding).verticalScroll(rememberScrollState())) {
            BeforeFold { beforeFold ->
                Column(
                    beforeFold.widthIn(max = DETAIL_PAGE_WIDTH).padding(pagePadding()),
                    verticalArrangement = Arrangement.spacedBy(24.dp),
                ) {
                    when (map.status) {
                        OwnMindMap.Status.READING, OwnMindMap.Status.DRAWING, OwnMindMap.Status.READY -> {
                            MapAndWords(map, state, actions, save, onZoom = { zoomed = true })
                        }

                        OwnMindMap.Status.NOT_DRAWN -> {
                            NotDrawn(map, state, actions)
                        }

                        OwnMindMap.Status.REFUSED -> {
                            NoMap(map, R.string.mindmaps_refused, maker)
                        }

                        OwnMindMap.Status.FAILED, OwnMindMap.Status.UNKNOWN_DEFAULT_OPEN_API -> {
                            LaunchedEffect(map.id) { map.words?.let(prefill) }
                            NoMap(map, R.string.mindmaps_own_failed, maker)
                        }
                    }
                }
            }
        }
    }

    if (state.sharing) ShareSheet(map, title, actions)
    if (deleting) {
        DeleteDialog(onConfirm = {
            deleting = false
            actions.delete()
        }, onDismiss = { deleting = false })
    }
}

/** The meter while it's on its way, the picture's square, what to do with a finished map, and its words. */
@Composable
private fun MapAndWords(
    map: OwnMindMap,
    state: OwnMapState,
    actions: OwnMapActions,
    save: (() -> Unit)?,
    onZoom: () -> Unit,
) {
    val outline = map.outline
    val ready = map.status == OwnMindMap.Status.READY
    if (map.onItsWay) MapMeter(map.stage)
    if (map.image != null || !ready) PictureSlot(map, onZoom = onZoom.takeIf { ready && outline != null })
    if (ready) {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            save?.let {
                OutlinedButton(onClick = it, leadingIcon = { ButtonIcon(R.drawable.ic_download) }) {
                    Text(stringResource(R.string.mindmaps_download))
                }
            }
            OutlinedButton(onClick = actions.share, busy = state.busy, leadingIcon = { ButtonIcon(R.drawable.ic_share) }) {
                Text(stringResource(R.string.mindmaps_share))
            }
        }
        if (state.isGuest) GuestKeep(actions.navigate)
    }
    if (ready && map.image == null) MindMapLine(stringResource(R.string.mindmaps_as_text_note))
    outline?.let { MindMapOutlineText(it) }
}

/** Where the map stands: reading the request, writing its words, drawing its picture. */
internal enum class MapStage { Reading, Writing, Drawing }

internal val OwnMindMap.stage: MapStage
    get() =
        when {
            status == OwnMindMap.Status.READING -> MapStage.Reading
            outline == null -> MapStage.Writing
            else -> MapStage.Drawing
        }

/** Three parts, each named, the one under way moving: no time is promised, only where the map is. */
@Composable
private fun MapMeter(stage: MapStage) {
    val labels = listOf(R.string.mindmaps_stage_reading, R.string.mindmaps_stage_writing, R.string.mindmaps_stage_drawing)
    val spoken = stringResource(labels[stage.ordinal])
    Row(
        Modifier.fillMaxWidth().clearAndSetSemantics {
            contentDescription = spoken
            liveRegion = LiveRegionMode.Polite
        },
        horizontalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        MapStage.entries.forEach { part ->
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                val shape = RoundedCornerShape(2.dp)
                val track = MaterialTheme.colorScheme.surfaceContainerHighest
                when {
                    part < stage -> {
                        Box(
                            Modifier
                                .fillMaxWidth()
                                .height(4.dp)
                                .clip(shape)
                                .background(MaterialTheme.colorScheme.primary),
                        )
                    }

                    part == stage -> {
                        LinearProgressIndicator(Modifier.fillMaxWidth().height(4.dp).clip(shape), trackColor = track)
                    }

                    else -> {
                        Box(
                            Modifier
                                .fillMaxWidth()
                                .height(4.dp)
                                .clip(shape)
                                .background(track),
                        )
                    }
                }
                Text(
                    stringResource(labels[part.ordinal]),
                    color = if (part == stage) MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.labelMedium,
                )
            }
        }
    }
}

/** The picture's square, held from the first frame; empty and quiet until the picture passed its check. */
@Composable
private fun PictureSlot(
    map: OwnMindMap,
    onZoom: (() -> Unit)?,
) {
    val shape = RoundedCornerShape(ZoonkRadius.lg)
    val image = map.image
    val alt = mindMapAlt(map.outline, map.title ?: map.words.orEmpty())
    val zoomLabel = stringResource(R.string.mindmaps_open_picture)
    Box(
        Modifier
            .fillMaxWidth()
            .aspectRatio(1f)
            .clip(shape)
            .background(MaterialTheme.colorScheme.surfaceContainerLow)
            .border(1.dp, MaterialTheme.colorScheme.outlineVariant, shape)
            .then(if (onZoom != null) Modifier.clickable(onClickLabel = zoomLabel, onClick = onZoom) else Modifier),
        contentAlignment = Alignment.Center,
    ) {
        if (image != null) {
            MapPicture(image.url, contentDescription = alt, modifier = Modifier.fillMaxSize(), contentScale = ContentScale.Fit)
        } else {
            Box(Modifier.size(48.dp), contentAlignment = Alignment.Center) { MapGlyph() }
        }
    }
}

/** A guest's map lives only in this app until they make an account, which keeps it. */
@Composable
private fun GuestKeep(navigate: (AppRoute) -> Unit) {
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        MindMapLine(stringResource(R.string.mindmaps_guest_keep))
        OutlinedButton(onClick = { navigate(AppRoute.Login) }) { Text(stringResource(R.string.mindmaps_create_account)) }
    }
}

/** "We haven't drawn this one yet": the words kept, the closest maps first, then what lets the learner make more. */
@Composable
private fun NotDrawn(
    map: OwnMindMap,
    state: OwnMapState,
    actions: OwnMapActions,
) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(stringResource(R.string.mindmaps_not_drawn), Modifier.semantics { heading() }, style = MaterialTheme.typography.titleLarge)
        map.words?.let { YourWords(it) }
    }
    if (map.nearMatches.isNotEmpty()) {
        Column {
            SectionHeader(stringResource(R.string.mindmaps_near_matches), Modifier.padding(bottom = 8.dp))
            Column {
                map.nearMatches.forEachIndexed { index, near ->
                    Divided(index > 0) { NearMatchRow(near) { actions.navigate(AppRoute.PublicMindMap(near.slug)) } }
                }
            }
        }
    }
    if (state.isGuest) {
        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            MindMapLine(stringResource(R.string.mindmaps_account_more))
            Button(onClick = { actions.navigate(AppRoute.Login) }) { Text(stringResource(R.string.mindmaps_create_account)) }
        }
    } else {
        state.cap?.let { MindMapLimit(it, LimitSubject.MindMaps, actions.navigate) }
    }
}

@Composable
private fun NearMatchRow(
    near: NearMindMap,
    onClick: () -> Unit,
) {
    ListRow(headline = { Text(near.title) }, onClick = onClick, leading = { MapMark(near.thumbnailUrl, MindMapShown.Ready) })
}

/** What the learner typed, kept as they wrote it. */
@Composable
private fun YourWords(words: String) {
    Text(
        words,
        Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(ZoonkRadius.lg))
            .background(MaterialTheme.colorScheme.surfaceContainerLow)
            .border(1.dp, MaterialTheme.colorScheme.outlineVariant, RoundedCornerShape(ZoonkRadius.lg))
            .padding(16.dp),
        style = MaterialTheme.typography.bodyLarge,
    )
}

/** A request that made no map: what the learner asked, why, and the box to ask again. */
@Composable
private fun NoMap(
    map: OwnMindMap,
    line: Int,
    maker: @Composable (Modifier) -> Unit,
) {
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        map.words?.takeIf { map.status == OwnMindMap.Status.REFUSED }?.let { YourWords(it) }
        Text(stringResource(line), Modifier.semantics { liveRegion = LiveRegionMode.Polite }, style = MaterialTheme.typography.bodyLarge)
    }
    maker(Modifier)
}

/** The map's menu in the top bar: stopping a private link while it's shared, and deleting the map. */
@Composable
private fun MapMenu(
    map: OwnMindMap,
    actions: OwnMapActions,
    onDelete: () -> Unit,
) {
    var open by remember { mutableStateOf(false) }
    Box {
        MoreButton(onClick = { open = true }, contentDescription = stringResource(R.string.mindmaps_more))
        DropdownMenu(expanded = open, onDismissRequest = { open = false }) {
            if (map.shareCode != null) {
                DropdownMenuItem(
                    text = { Text(stringResource(R.string.mindmaps_stop_sharing)) },
                    onClick = {
                        open = false
                        actions.stopSharing()
                    },
                    leadingIcon = { Icon(painterResource(R.drawable.ic_link), contentDescription = null) },
                )
            }
            DropdownMenuItem(
                text = { Text(stringResource(R.string.mindmaps_delete)) },
                onClick = {
                    open = false
                    onDelete()
                },
                leadingIcon = { Icon(painterResource(R.drawable.ic_delete), contentDescription = null) },
            )
        }
    }
}

/** A private map's link: who can open it, the link to copy, and the way to stop it. */
@Composable
private fun ShareSheet(
    map: OwnMindMap,
    title: String,
    actions: OwnMapActions,
) {
    val clipboard = LocalClipboard.current
    val scope = rememberCoroutineScope()
    val language = currentLocale().language
    val link = map.shareCode?.let { AppLink.webUrl("/m/$it", language) }
    TitledSheet(title = stringResource(R.string.mindmaps_share_title), onDismiss = actions.closeShare) {
        Row(horizontalArrangement = Arrangement.spacedBy(16.dp), verticalAlignment = Alignment.CenterVertically) {
            MapMark(map.image?.thumbnailUrl, MindMapShown.Ready)
            Text(title, Modifier.weight(1f), style = MaterialTheme.typography.titleMedium)
        }
        MindMapLine(stringResource(R.string.mindmaps_share_private))
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Button(
                onClick = {
                    link ?: return@Button
                    scope.launch {
                        clipboard.setClipEntry(ClipEntry(ClipData.newPlainText(title, link)))
                        actions.copied()
                    }
                },
                modifier = Modifier.fillMaxWidth(),
                enabled = link != null,
                leadingIcon = { ButtonIcon(R.drawable.ic_content_copy) },
            ) { Text(stringResource(R.string.mindmaps_copy_link)) }
            OutlinedButton(onClick = actions.stopSharing, modifier = Modifier.fillMaxWidth(), busy = false) {
                Text(stringResource(R.string.mindmaps_stop_sharing))
            }
        }
    }
}

@Composable
private fun DeleteDialog(
    onConfirm: () -> Unit,
    onDismiss: () -> Unit,
) {
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(stringResource(R.string.mindmaps_delete_title)) },
        text = { Text(stringResource(R.string.mindmaps_delete_body)) },
        confirmButton = { TextButton(onClick = onConfirm) { Text(stringResource(R.string.mindmaps_delete)) } },
        dismissButton = { TextButton(onClick = onDismiss) { Text(stringResource(R.string.mindmaps_cancel)) } },
    )
}

/** The system's share sheet with the map's address. */
internal fun android.content.Context.shareLink(url: String) {
    val send =
        Intent(Intent.ACTION_SEND).apply {
            type = "text/plain"
            putExtra(Intent.EXTRA_TEXT, url)
        }
    startActivity(Intent.createChooser(send, null))
}
