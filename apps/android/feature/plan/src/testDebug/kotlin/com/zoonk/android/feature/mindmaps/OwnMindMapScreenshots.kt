package com.zoonk.android.feature.mindmaps

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import androidx.activity.ComponentActivity
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.material3.Surface
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onRoot
import androidx.lifecycle.SavedStateHandle
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.window.testing.layout.WindowLayoutInfoPublisherRule
import coil3.ImageLoader
import coil3.asImage
import coil3.decode.DataSource
import coil3.intercept.Interceptor
import coil3.request.SuccessResult
import com.zoonk.android.R
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.PrivateImages
import com.zoonk.android.data.SignInResult
import com.zoonk.android.feature.onboarding.AttachedSource
import com.zoonk.android.feature.onboarding.FakeOnboardingApi
import com.zoonk.android.feature.onboarding.MaterialKind
import com.zoonk.android.feature.onboarding.OnboardingStore
import com.zoonk.android.feature.onboarding.PickedFile
import com.zoonk.android.ui.components.GoalBox
import com.zoonk.android.ui.components.LocalPrivatePictures
import com.zoonk.android.ui.components.PrivatePictures
import com.zoonk.android.ui.scaffold.unfoldBook
import com.zoonk.android.ui.testing.captureRender
import com.zoonk.android.ui.testing.writeRender
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.models.LibraryMindMapSave
import com.zoonk.api.models.MindMapImage
import com.zoonk.api.models.MindMapRequestAnswer
import com.zoonk.api.models.MindMapRequestInput
import com.zoonk.api.models.MindMapShare
import com.zoonk.api.models.NearMindMap
import com.zoonk.api.models.OwnMindMap
import com.zoonk.api.models.OwnMindMaps
import com.zoonk.api.models.PublicMindMap
import com.zoonk.api.models.SharedMindMap
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import okhttp3.HttpUrl.Companion.toHttpUrl
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File
import java.util.UUID
import kotlin.time.Instant

/**
 * Review screenshots of the learner's own mind maps: the Yours tab, the maker's box, and one map from its wait to its
 * result, written only on demand: `./gradlew :feature:plan:testDebugUnitTest --tests '*OwnMindMapScreenshots*' --rerun
 * -Pzoonk.shots=<folder>`.
 */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class OwnMindMapScreenshots {
    @get:Rule(order = 0)
    val folds = WindowLayoutInfoPublisherRule()

    @get:Rule(order = 1)
    val compose = createAndroidComposeRule<ComponentActivity>()

    private val folder = System.getProperty("zoonk.shots").orEmpty()

    @Before
    fun onlyOnDemand() = assumeTrue("Pass -Pzoonk.shots=<folder> to write them", folder.isNotEmpty())

    @Test
    @Config(qualifiers = "w411dp-h1400dp-xxhdpi")
    fun phone() = capture("phone")

    @Test
    @Config(qualifiers = "w411dp-h1400dp-night-xxhdpi")
    fun phoneDark() = capture("phone-dark", dark = true)

    @Test
    @Config(qualifiers = "pt-rBR-w411dp-h1400dp-xxhdpi")
    fun phonePortuguese() = capture("phone-pt")

    @Test
    @Config(qualifiers = "w411dp-h2800dp-xxhdpi")
    fun phoneAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        capture("phone-font200")
    }

    @Test
    @Config(qualifiers = "w852dp-h883dp-xhdpi")
    fun book() = capture("book", fold = true)

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-xhdpi")
    fun expanded() = capture("expanded")

    private fun capture(
        name: String,
        dark: Boolean = false,
        fold: Boolean = false,
    ) {
        var index by mutableIntStateOf(0)
        compose.setContent {
            ZoonkTheme(darkTheme = dark) {
                val pictures = remember { pictures() }
                CompositionLocalProvider(LocalPrivatePictures provides pictures) {
                    Surface { key(index) { screens()[index].second() } }
                }
            }
        }
        if (fold) compose.unfoldBook(folds)
        screens().indices.forEach { screen ->
            index = screen
            compose.waitForIdle()
            write("${screens()[screen].first}-$name", compose.onRoot().captureRender().asAndroidBitmap())
        }
    }

    private val maker by lazy { newMaker() }

    /** An account's empty box; each map page gets its own, as each screen has its own in the app. */
    private fun newMaker(): MindMapMakerViewModel {
        val session = FakeSession(SESSION)
        val cache = AppCache(session, CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate))
        return MindMapMakerViewModel(
            OwnMindMapStore(NoOwnMindMapApi, cache),
            OnboardingStore(FakeOnboardingApi(), cache, session) { SignInResult.SignedIn },
            SavedStateHandle(),
        )
    }

    /** An account's box holding a photo and a pasted text, as they show once they're added. */
    private val holdingMaker by lazy {
        val session = FakeSession(SESSION)
        val cache = AppCache(session, CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate))
        MindMapMakerViewModel(
            OwnMindMapStore(NoOwnMindMapApi, cache),
            OnboardingStore(FakeOnboardingApi(), cache, session) { SignInResult.SignedIn },
            SavedStateHandle(),
        ).apply {
            box.words.edit { replace(0, length, "the water cycle") }
            box.composer.show(
                listOf(
                    AttachedSource("photo", "IMG_20261210_154200.jpg", kind = MaterialKind.Photo),
                    AttachedSource("text", "Evaporation, condensation and…", kind = MaterialKind.Text),
                ),
            )
        }
    }

    /** A guest's box holding their words and a file past what a guest can add, refused whole by the API. */
    private val guestMaker by lazy {
        val session = FakeSession(SESSION)
        val cache = AppCache(session, CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate))
        val api =
            FakeOnboardingApi().apply {
                attachFailure = ApiException(ApiError.Unavailable, "SIGN_UP_REQUIRED", 403, buildJsonObject { put("bound", "pages") })
            }
        MindMapMakerViewModel(
            OwnMindMapStore(NoOwnMindMapApi, cache),
            OnboardingStore(api, cache, session) { SignInResult.SignedIn },
            SavedStateHandle(),
        ).apply {
            box.words.edit { replace(0, length, "the water cycle") }
            box.addFile(PickedFile("Water cycle notes.pdf", "application/pdf", 3) { "abc".byteInputStream() }, "en", null, guest = true)
        }
    }

    private fun screens(): List<Pair<String, @Composable () -> Unit>> {
        val box: @Composable (Modifier) -> Unit = { MindMapMaker(maker, NoSources.sources, {}, it) }
        val yours = YoursTab(listOf(READY_PUBLIC, READY_PRIVATE, SHARED_PRIVATE, DRAWING_LISTED, DRAWING_PRIVATE), open = {}, maker = box)
        return listOf<Pair<String, @Composable () -> Unit>>(
            "yours-empty" to { OwnMindMapsPage(YoursTab(emptyList(), open = {}, maker = box), back = {}) },
            "yours-empty-guest-over-bound" to {
                OwnMindMapsPage(
                    YoursTab(emptyList(), open = {}, maker = { MindMapMaker(guestMaker, NoSources.sources, {}, it, guest = true) }),
                    back = {},
                )
            },
            "yours-empty-holding" to {
                OwnMindMapsPage(
                    YoursTab(emptyList(), open = {}, maker = { MindMapMaker(holdingMaker, NoSources.sources, {}, it) }),
                    back = {},
                )
            },
            "yours" to { OwnMindMapsPage(yours, back = {}) },
            "mind-maps-with-yours" to {
                MindMapsPage(goalMindMaps(), MindMapsState(mapCaps = MapCaps(3, 30)), MindMapsActions({}, {}, {}, {}), yours = yours)
            },
            "mind-maps-chapters" to {
                MindMapsPage(
                    goalMindMaps(),
                    MindMapsState(mapCaps = MapCaps(3, 30)),
                    MindMapsActions({}, {}, {}, {}),
                    initialTab = StudyTab.Chapters,
                    yours = yours,
                )
            },
            "own-reading" to { Own(own(OwnMindMap.Status.READING, title = null)) },
            "own-writing" to { Own(own(OwnMindMap.Status.DRAWING)) },
            "own-drawing" to { Own(own(OwnMindMap.Status.DRAWING, outline = true)) },
            "own-ready" to { Own(READY_PUBLIC) },
            "own-ready-question" to { Own(own(OwnMindMap.Status.READY, title = "How small is an atom?", outline = true, image = true)) },
            "own-ready-guest" to { Own(READY_PRIVATE, OwnMapState(isGuest = true)) },
            "own-ready-no-picture" to { Own(own(OwnMindMap.Status.READY, outline = true)) },
            "own-not-drawn-guest" to { Own(NOT_DRAWN, OwnMapState(isGuest = true)) },
            "own-not-drawn-free" to { Own(NOT_DRAWN) },
            "own-refused" to { Own(own(OwnMindMap.Status.REFUSED, title = null, words = "my neighbor's address")) },
            "own-failed" to { Own(own(OwnMindMap.Status.FAILED, title = null)) },
            "public-map" to { Linked(MapKeep(kept = false) {}) },
            "public-map-saved" to { Linked(MapKeep(kept = true) {}) },
            "shared-map" to { Linked(null) },
        )
    }

    @Composable
    private fun Own(
        map: OwnMindMap,
        state: OwnMapState = OwnMapState(),
    ) {
        val box = remember(map.id, map.status) { newMaker() }
        OwnMindMapPage(
            map,
            state,
            OwnMapActions(close = {}, navigate = {}),
            maker = { MindMapMaker(box, NoSources.sources, {}, it) },
            retry = { MapRetry(box, map, {}) { MindMapMaker(box, NoSources.sources, {}, it) } },
            understand = { title ->
                val words = understandWords(title)
                GoalBox(state = rememberTextFieldState(words), onSubmit = {}, isSubmitting = false, placeholder = title)
            },
        )
    }

    /** A map from a link: a public one the reader can keep ([bookmark]), or a private one shared by its link. */
    @Composable
    private fun Linked(bookmark: MapKeep?) {
        val box = remember { newMaker() }
        ReaderMap(
            title = "Waves and sound",
            image = IMAGE,
            outline = chapterMindMap("ready").outline,
            close = {},
            save = {},
            drawing = false,
            link = "/map/waves-and-sound",
            maker = { MindMapMaker(box, NoSources.sources, {}, it) },
            bookmark = bookmark,
        )
    }

    private fun pictures(): PrivatePictures {
        val image = Bitmap.createBitmap(1024, 1024, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(image)
        val ink = Paint(Paint.ANTI_ALIAS_FLAG)
        canvas.drawColor(Color.rgb(248, 250, 252))
        ink.color = Color.rgb(71, 85, 105)
        ink.strokeWidth = 8f
        listOf(250f, 512f, 774f).forEach { canvas.drawLine(340f, 512f, 610f, it, ink) }
        ink.color = Color.rgb(224, 231, 255)
        canvas.drawRoundRect(55f, 454f, 420f, 570f, 32f, 32f, ink)
        ink.color = Color.rgb(204, 251, 241)
        listOf(250f, 512f, 774f).forEach { canvas.drawRoundRect(570f, it - 58f, 969f, it + 58f, 32f, 32f, ink) }
        val loader =
            ImageLoader
                .Builder(compose.activity)
                .components { add(Interceptor { chain -> SuccessResult(image.asImage(), chain.request, DataSource.MEMORY) }) }
                .build()
        return PrivatePictures(PrivateImages("https://api.zoonk.test/v1/".toHttpUrl(), loader), SESSION)
    }

    private fun write(
        name: String,
        bitmap: Bitmap,
    ) {
        val file = File(folder, "$name.png")
        writeRender(file, bitmap)
        println("Screenshot ${file.path}")
    }

    private companion object {
        val SESSION = AuthenticatedSession("ana", "token-a", "local-a")
        val IMAGE =
            MindMapImage(2048, "https://maps.zoonk.test/photosynthesis-thumb.webp", "https://maps.zoonk.test/photosynthesis.webp", 2048)

        fun own(
            status: OwnMindMap.Status,
            title: String? = "Waves and sound",
            outline: Boolean = false,
            image: Boolean = false,
            words: String? = "waves and sound",
            visibility: OwnMindMap.Visibility? = OwnMindMap.Visibility.PUBLIC,
            near: List<NearMindMap> = emptyList(),
            id: Int = 1,
            shareCode: String? = null,
        ) = OwnMindMap(
            createdAt = Instant.parse("2026-12-10T12:00:00Z"),
            generationId = null,
            id = UUID.fromString("d0000000-0000-4000-8000-%012d".format(java.util.Locale.ROOT, id)),
            image = IMAGE.takeIf { image },
            nearMatches = near,
            outline = chapterMindMap("ready").outline.takeIf { outline },
            shareCode = shareCode,
            slug = "photosynthesis".takeIf { visibility == OwnMindMap.Visibility.PUBLIC },
            status = status,
            title = title,
            visibility = visibility,
            words = words,
        )

        val READY_PUBLIC = own(OwnMindMap.Status.READY, outline = true, image = true)
        val READY_PRIVATE =
            own(
                OwnMindMap.Status.READY,
                title = "My biology notes, chapter 4",
                outline = true,
                image = true,
                words = null,
                visibility = OwnMindMap.Visibility.PRIVATE,
                id = 2,
            )
        val SHARED_PRIVATE =
            own(
                OwnMindMap.Status.READY,
                title = "Lab safety rules",
                outline = true,
                image = true,
                words = null,
                visibility = OwnMindMap.Visibility.PRIVATE,
                id = 5,
                shareCode = "k3v9p2",
            )
        val DRAWING_LISTED = own(OwnMindMap.Status.DRAWING, title = "The French Revolution", outline = true, id = 3)
        val DRAWING_PRIVATE =
            own(
                OwnMindMap.Status.READING,
                title = null,
                words = "Notes from Tuesday's lecture",
                visibility = OwnMindMap.Visibility.PRIVATE,
                id = 4,
            )
        val NOT_DRAWN =
            own(
                OwnMindMap.Status.NOT_DRAWN,
                title = null,
                words = "how plants make food from light",
                near =
                    listOf(
                        NearMindMap("photosynthesis", IMAGE.thumbnailUrl, "Photosynthesis"),
                        NearMindMap("cellular-respiration", IMAGE.thumbnailUrl, "Cellular respiration"),
                        NearMindMap("chloroplasts", null, "Chloroplasts"),
                    ),
            )
    }
}

/** Renders ask for nothing: a read or a write here is a mistake in the fixture. */
private object NoOwnMindMapApi : OwnMindMapApi {
    override suspend fun list(session: AuthenticatedSession): OwnMindMaps = error("No reads in renders")

    override suspend fun map(
        session: AuthenticatedSession,
        id: UUID,
    ): OwnMindMap = error("No reads in renders")

    override suspend fun request(
        session: AuthenticatedSession,
        input: MindMapRequestInput,
    ): MindMapRequestAnswer = error("No writes in renders")

    override suspend fun retry(
        session: AuthenticatedSession,
        id: UUID,
        clientKey: UUID,
    ): MindMapRequestAnswer = error("No writes in renders")

    override suspend fun savedLibrary(
        session: AuthenticatedSession,
        slug: String,
    ): LibraryMindMapSave = error("No reads in renders")

    override suspend fun delete(
        session: AuthenticatedSession,
        id: UUID,
    ) = error("No writes in renders")

    override suspend fun share(
        session: AuthenticatedSession,
        id: UUID,
    ): MindMapShare = error("No writes in renders")

    override suspend fun stopSharing(
        session: AuthenticatedSession,
        id: UUID,
    ) = error("No writes in renders")

    override suspend fun library(
        session: AuthenticatedSession?,
        slug: String,
    ): PublicMindMap = error("No reads in renders")

    override suspend fun saveLibrary(
        session: AuthenticatedSession,
        slug: String,
    ): OwnMindMap = error("No writes in renders")

    override suspend fun shared(
        session: AuthenticatedSession?,
        code: String,
    ): SharedMindMap = error("No reads in renders")
}

private object NoSources {
    val sources by lazy {
        val session = FakeSession(AuthenticatedSession("ana", "token-a", "local-a"))
        OnboardingStore(FakeOnboardingApi(), AppCache(session, CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)), session) {
            SignInResult.SignedIn
        }.sources
    }
}
