package com.zoonk.android.feature.mindmaps

import android.net.Uri
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.SignInResult
import com.zoonk.android.data.Visit
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.player.LessonTitle
import com.zoonk.android.navigation.AppLink
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.TaskNotFound
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.LimitTier
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.android.ui.components.LocalPrivatePictures
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.components.PrivatePictures
import com.zoonk.android.ui.scaffold.BeforeFold
import com.zoonk.android.ui.scaffold.DETAIL_PAGE_WIDTH
import com.zoonk.android.ui.scaffold.TaskScaffold
import com.zoonk.android.ui.scaffold.pagePadding
import com.zoonk.android.ui.shareLink
import com.zoonk.api.models.MindMapImage
import com.zoonk.api.models.MindMapOutline
import com.zoonk.api.models.PublicMindMap
import com.zoonk.api.models.SharedMindMap
import kotlinx.coroutines.launch
import java.io.OutputStream
import java.util.UUID

/**
 * A map opened by its address, with no goal: its picture to save, and for a public map, keeping it in the learner's
 * list ("Save"), which a second tap takes off again. A visitor's Save makes them a guest first, whose list moves to
 * their account; the reader outlives that sign-in, so what the Save came to is said on the visit that tapped it.
 */
class MindMapReaderViewModel(
    private val store: OwnMindMapStore,
    pictures: MindMapStore,
    private val currentSession: () -> AuthenticatedSession?,
    files: (Uri) -> OutputStream?,
    private val startGuest: suspend () -> SignInResult,
) : ViewModel() {
    val visit = Visit()

    val keepFailed = visit.outcome<Boolean>()

    var keeping by mutableStateOf(false)
        private set

    private val saves =
        MapPictureSaves(
            pictures.pictureScope,
            visit,
            pictures::picture,
            currentSession,
            files,
            kotlinx.coroutines.Dispatchers.IO,
            ::pngOf,
        )

    val pictureSaved get() = saves.saved

    fun savePicture(
        url: String,
        to: Uri,
    ) = saves.save(url, to)

    /** Keeps the public map at [slug] in the learner's list, or takes the row [kept] off it. */
    fun keep(
        slug: String,
        kept: UUID?,
    ) {
        if (keeping) return
        keeping = true
        val started = visit.number
        viewModelScope.launch {
            val guest = if (currentSession() == null) startGuest() else SignInResult.SignedIn
            val result =
                when {
                    guest is SignInResult.Failed -> MutationResult.Failed(guest.error)
                    guest == SignInResult.Obsolete -> MutationResult.Obsolete
                    kept == null -> store.saveLibrary(slug)
                    else -> store.delete(kept)
                }
            if (result is MutationResult.Failed) keepFailed.send(started, kept == null)
            keeping = false
        }
    }
}

@Composable
private fun rememberReader(
    app: AppContainer,
    key: String,
): MindMapReaderViewModel {
    val files = LocalContext.current.applicationContext.contentResolver
    return viewModel(key = "mind-map-reader-$key") {
        MindMapReaderViewModel(
            app.ownMindMaps,
            app.mindMaps,
            { app.sessions.current },
            files::openOutputStream,
            app.account::startAsGuest,
        )
    }
}

/** A public map at its address (main's `/map/{slug}`): open to anyone, who can keep it in their list. */
@Composable
fun PublicMindMapScreen(
    route: AppRoute.PublicMindMap,
    app: AppContainer,
    navigator: AppNavigator,
) {
    val resource = app.ownMindMaps.library[route.slug]
    val state by resource.collectShown()
    val reader = rememberReader(app, route.slug)
    val session = app.sessions.current
    val saved by app.ownMindMaps.librarySave[route.slug].collectShown()
    val kept = saved.value?.mindMapId
    ReaderOutcomes(app, reader)

    MapLoaded(state, navigator, onRetry = { resource.refresh() }) { map ->
        val outline = map.outline
        CompositionLocalProvider(LocalPrivatePictures provides PrivatePictures(app.images, session)) {
            ReaderMap(
                title = map.title,
                image = map.image,
                outline = outline,
                drawing = map.isDrawing,
                close = { navigator.closeTask() },
                save = map.image?.let { rememberSavePicture(reader::savePicture, it, map.title) },
                link = "/map/${route.slug}",
                maker = makerFor(app, navigator),
                bookmark = MapKeep(kept != null) { reader.keep(route.slug, kept) },
            )
        }
    }
}

/** Only while the API says so: a state newer than the build shows what the map has. */
internal val PublicMindMap.isDrawing get() = status == PublicMindMap.Status.DRAWING

internal val SharedMindMap.isDrawing get() = status == SharedMindMap.Status.DRAWING

/** A private map shared by its link (main's `/m/{code}`): it stops opening as soon as its owner stops sharing. */
@Composable
fun SharedMindMapScreen(
    route: AppRoute.SharedMindMap,
    app: AppContainer,
    navigator: AppNavigator,
) {
    val resource = app.ownMindMaps.shared[route.code]
    val state by resource.collectShown()
    val reader = rememberReader(app, route.code)
    val session = app.sessions.current
    ReaderOutcomes(app, reader)

    MapLoaded(state, navigator, onRetry = { resource.refresh() }) { map ->
        val picture =
            app.api.baseUrl
                .newBuilder()
                .addPathSegments("shared/mind-maps")
                .addPathSegment(route.code)
                .addPathSegment("image")
                .build()
        val image =
            map.image?.let {
                MindMapImage(
                    height = it.height,
                    thumbnailUrl =
                        picture
                            .newBuilder()
                            .addQueryParameter("size", "thumbnail")
                            .build()
                            .toString(),
                    url = picture.toString(),
                    width = it.width,
                )
            }
        CompositionLocalProvider(LocalPrivatePictures provides PrivatePictures(app.images, session)) {
            ReaderMap(
                title = map.title,
                image = image,
                outline = map.outline,
                drawing = map.isDrawing,
                close = { navigator.closeTask() },
                save = image?.let { rememberSavePicture(reader::savePicture, it, map.title) },
                link = "/m/${route.code}",
                maker = makerFor(app, navigator),
            )
        }
    }
}

@Composable
private fun ReaderOutcomes(
    app: AppContainer,
    reader: MindMapReaderViewModel,
) {
    VisitOf(reader.visit)
    ActOn(reader.pictureSaved) {
        app.snackbars.show(
            if (it ==
                PictureSave.Saved
            ) {
                R.string.mindmaps_saved
            } else {
                R.string.mindmaps_save_failed
            },
        )
    }
    ActOn(reader.keepFailed) { app.snackbars.show(if (it) R.string.mindmaps_save_map_failed else R.string.mindmaps_remove_map_failed) }
}

/** A map's read: the map once it's here, a spinner while it loads, a way back when it doesn't open. */
@Composable
internal fun <T> MapLoaded(
    state: LoadState<T>,
    navigator: AppNavigator,
    onRetry: suspend () -> Unit,
    content: @Composable (T) -> Unit,
) {
    val scope = rememberCoroutineScope()
    val close: () -> Unit = { navigator.closeTask() }
    when (state) {
        is LoadState.Loaded -> {
            content(state.value)
        }

        is LoadState.Failed -> {
            if (state.error == ApiError.NotFound) {
                TaskNotFound(navigator)
            } else {
                TaskScaffold(onClose = close) { LoadFailedMessage(onRetry = { scope.launch { onRetry() } }, Modifier.padding(it)) }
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

/** Whether the map is in the learner's list, and the tap that keeps it there or takes it off. */
internal class MapKeep(
    val kept: Boolean,
    val toggle: () -> Unit,
)

/** The maker's box under a map from a link, for a reader with a session to make it with. */
@Composable
private fun makerFor(
    app: AppContainer,
    navigator: AppNavigator,
): (@Composable (Modifier) -> Unit)? {
    val host = mindMapsHost(app) ?: return null
    val maker = rememberMindMapMaker(app)
    val allowance by app.subscriptions.allowance.collectShown()
    val guest = host.tier() == LimitTier.Guest
    return { modifier -> MindMapMaker(maker, app.onboarding.sources, navigator::open, modifier, guest, allowance.value) }
}

/**
 * Main's `PublicMapView`: a map from a link as a page, its picture (once it passed its check) opening full screen, what
 * to do with it, the map as text, and the box to make one of the reader's own. A public map still being drawn reads
 * as its words until its picture passed.
 */
@Composable
internal fun ReaderMap(
    title: String,
    image: MindMapImage?,
    outline: MindMapOutline?,
    close: () -> Unit,
    save: (() -> Unit)?,
    drawing: Boolean,
    link: String,
    maker: (@Composable (Modifier) -> Unit)?,
    bookmark: MapKeep? = null,
) {
    var zoomed by rememberSaveable { mutableStateOf(false) }
    val context = LocalContext.current
    val picture = image.takeUnless { drawing }
    if (outline == null) {
        TaskScaffold(onClose = close) { PageLoading(Modifier.padding(it), MaterialTheme.colorScheme.tertiary) }
        return
    }
    if (zoomed && picture != null) {
        BackHandler { zoomed = false }
        MindMapViewer(
            ViewedMap(title, picture, outline, saved = bookmark?.kept == true),
            onClose = { zoomed = false },
            onSave = save,
            onBookmark = bookmark?.toggle,
        )
        return
    }
    TaskScaffold(onClose = close, title = { LessonTitle(title) }) { padding ->
        Box(Modifier.fillMaxSize().padding(padding).verticalScroll(rememberScrollState())) {
            BeforeFold { beforeFold ->
                Column(
                    beforeFold.widthIn(max = DETAIL_PAGE_WIDTH).padding(pagePadding()),
                    verticalArrangement = Arrangement.spacedBy(24.dp),
                ) {
                    if (picture != null) PictureSlot(picture, mindMapAlt(outline, title), title, onZoom = { zoomed = true })
                    MapActions(
                        save = save.takeIf { picture != null },
                        share = { context.shareLink(AppLink.shareUrl(link)) },
                        sharing = false,
                        third = bookmark?.let { keep -> { modifier -> MapSaveButton(keep.kept, keep.toggle, modifier) } },
                    )
                    MindMapOutlineText(outline)
                    maker?.let { box ->
                        HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                        Text(
                            stringResource(R.string.mindmaps_make_your_own),
                            Modifier.semantics { heading() },
                            style = MaterialTheme.typography.titleLarge,
                        )
                        box(Modifier)
                    }
                }
            }
        }
    }
}
