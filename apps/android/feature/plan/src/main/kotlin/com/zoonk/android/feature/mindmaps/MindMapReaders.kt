package com.zoonk.android.feature.mindmaps

import android.net.Uri
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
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
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.TaskNotFound
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.android.ui.components.LocalPrivatePictures
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.components.PrivatePictures
import com.zoonk.android.ui.scaffold.TaskScaffold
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
 * their account.
 */
class MindMapReaderViewModel(
    private val store: OwnMindMapStore,
    pictures: MindMapStore,
    private val session: AuthenticatedSession?,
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
            viewModelScope,
            visit,
            { url -> pictures.picture(session, url) },
            { currentSession() == session },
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
    val session = app.sessions.current
    return viewModel(key = "mind-map-reader-$key-${session?.localId}") {
        MindMapReaderViewModel(
            app.ownMindMaps,
            app.mindMaps,
            session,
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
    val own by app.ownMindMaps.list.collectShown()
    val kept =
        own.value
            ?.mindMaps
            ?.firstOrNull { it.slug == route.slug }
            ?.id
    ReaderOutcomes(app, reader)

    MapLoaded(state, navigator, onRetry = { resource.refresh() }) { map ->
        val outline = map.outline
        CompositionLocalProvider(LocalPrivatePictures provides PrivatePictures(app.images, session)) {
            ReaderMap(
                title = map.title,
                image = map.image,
                outline = outline,
                drawing = map.status == PublicMindMap.Status.DRAWING,
                navigator = navigator,
                save = map.image?.let { rememberSavePicture(reader::savePicture, it, map.title) },
                bookmark = MapKeep(kept != null) { reader.keep(route.slug, kept) },
            )
        }
    }
}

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
        val image =
            map.image?.let {
                MindMapImage(
                    height = it.height,
                    thumbnailUrl = picture.addQueryParameter("size", "thumbnail").build().toString(),
                    url = picture.build().toString(),
                    width = it.width,
                )
            }
        CompositionLocalProvider(LocalPrivatePictures provides PrivatePictures(app.images, session)) {
            ReaderMap(
                title = map.title,
                image = image,
                outline = map.outline,
                drawing = map.status == SharedMindMap.Status.DRAWING,
                navigator = navigator,
                save = image?.let { rememberSavePicture(reader::savePicture, it, map.title) },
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
private fun <T> MapLoaded(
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

/** The map full screen, as a chapter's opens; a public map still being drawn reads as its words until its picture passed. */
@Composable
private fun ReaderMap(
    title: String,
    image: MindMapImage?,
    outline: MindMapOutline?,
    navigator: AppNavigator,
    save: (() -> Unit)?,
    drawing: Boolean,
    bookmark: MapKeep? = null,
) {
    val close: () -> Unit = { navigator.closeTask() }
    if (outline == null) {
        TaskScaffold(onClose = close) { PageLoading(Modifier.padding(it), MaterialTheme.colorScheme.tertiary) }
        return
    }
    MindMapViewer(
        ViewedMap(title, image, outline, saved = bookmark?.kept == true, drawing = drawing),
        onClose = close,
        onSave = save,
        onBookmark = bookmark?.toggle,
    )
}
