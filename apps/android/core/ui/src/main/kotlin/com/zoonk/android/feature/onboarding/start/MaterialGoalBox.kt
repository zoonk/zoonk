package com.zoonk.android.feature.onboarding.start

import android.net.Uri
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.foundation.text.input.clearText
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.serialization.saved
import androidx.lifecycle.viewmodel.compose.SavedStateHandleSaveableApi
import androidx.lifecycle.viewmodel.compose.saveable
import com.zoonk.android.data.KeyedResources
import com.zoonk.android.data.Visit
import com.zoonk.android.feature.onboarding.AttachedSource
import com.zoonk.android.feature.onboarding.MAX_GOAL_LENGTH
import com.zoonk.android.feature.onboarding.MaterialKind
import com.zoonk.android.feature.onboarding.OnboardingStore
import com.zoonk.android.feature.onboarding.PastedMaterial
import com.zoonk.android.feature.onboarding.PickedFile
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.GoalBox
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.api.models.AllowanceResponse
import com.zoonk.api.models.Source
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch

/**
 * A goal box anyone adds material to, a guest included, as the mind map maker's and a company's: the words, what's picked,
 * pasted or dropped into it, and sending them together. What's past a guest's bounds stays as a chip that says so and is
 * never sent. [send] gets the words and the ids of all that's in the box, once it's all added; it runs in the host's
 * [scope]. The words and the material survive the process, kept in [handle] under [key]; what's on its way doesn't, since a
 * restore is a new visit. [sentWords] and [sent] open the box with an earlier send, to change it.
 */
@OptIn(SavedStateHandleSaveableApi::class)
@Stable
class MaterialBox(
    material: OnboardingStore,
    handle: SavedStateHandle,
    key: String,
    private val scope: CoroutineScope,
    visit: Visit,
    sentWords: String = "",
    sent: List<AttachedSource> = emptyList(),
    capacity: Int = MAX_GOAL_SOURCES,
    private val send: suspend (words: String, sourceIds: List<String>, language: String) -> Unit,
) {
    val words = handle.saveable(key = "${key}Words", saver = TextFieldState.Saver) { TextFieldState(sentWords) }

    private var savedMaterial by handle.saved(key = "${key}Material") { sent.map(::keptChip) }

    val composer =
        MaterialComposer(material, scope, visit, capacity, restored = savedMaterial, onSaved = { savedMaterial = it })

    /** Material the last send found gone, marked until it's removed. */
    var gone by mutableStateOf(emptySet<String>())
        private set

    var isSending by mutableStateOf(false)
        private set

    /** Words sent while material was still being added: they go once it's added, with it. */
    var held by mutableStateOf<String?>(null)
        private set

    /** Nothing in the box changes while it's sent. */
    val isBusy get() = isSending || held != null

    /** The words the box starts with, as something that wasn't made gives them back. */
    fun prefill(text: String) {
        if (words.text.isEmpty()) words.edit { replace(0, length, text) }
    }

    fun markGone(sourceIds: Collection<String>) {
        gone = sourceIds.toSet()
    }

    /** What the box held was sent, so it starts empty. */
    fun clear() {
        words.clearText()
        composer.clear()
        gone = emptySet()
    }

    /** A paste the box doesn't keep as words; false leaves it there. */
    fun paste(
        pasted: PastedMaterial,
        canUpload: Boolean,
        language: String,
    ): Boolean = composer.paste(pasted, hasAccount = true, canUpload = canUpload && composer.uploadsOpen, language = language)

    /** [guest] catches a file over a guest's size before it's sent. */
    fun addFile(
        file: PickedFile,
        language: String,
        preview: String?,
        guest: Boolean,
    ) = composer.addFile(file, language, preview, guest)

    /** Pictures a keyboard sent or a drag dropped on the box, each with what shows it on its chip. */
    fun receivePictures(
        pictures: List<Pair<PickedFile, String?>>,
        canUpload: Boolean,
        language: String,
        guest: Boolean,
    ) {
        if (!canUpload || !composer.uploadsOpen) return
        pictures.forEach { (file, preview) -> addFile(file, language, preview, guest) }
    }

    fun putBack(key: String) = composer.putBack(key, words)

    fun remove(key: String) {
        gone -= key
        composer.remove(key)
    }

    /**
     * One send at a time. Words sent while material is being added wait for it; text held on the device is registered
     * first, and when a piece can't be, nothing is sent and the box says why.
     */
    fun submit(language: String) {
        val typed = words.text.trim().toString()
        if (isSending) return
        if (composer.isAdding) {
            held = typed
            return
        }
        held = null
        if (typed.isEmpty() && !composer.hasSendable) return
        isSending = true
        scope.launch {
            try {
                val sourceIds = if (composer.registerHeld(language)) composer.sourceIds.filterNot { it in gone } else null
                if (sourceIds != null && (sourceIds.isNotEmpty() || typed.isNotEmpty())) send(typed, sourceIds, language)
            } finally {
                isSending = false
            }
        }
    }

    /** Words held while material was added go once it is; if it couldn't be, nothing is sent and the box says why. */
    fun sendHeld(language: String) {
        if (held == null || composer.isAdding) return
        if (composer.failure != null) {
            held = null
            return
        }
        submit(language)
    }

    fun close() = composer.close()
}

private fun keptChip(source: AttachedSource) = KeptChip(source.id, source.kind ?: MaterialKind.File, source.title, source)

/** [box] drawn: the goal box, what shows under it, and the sheet a pasted text opens. [error] says why the last send went nowhere. */
@Composable
fun MaterialGoalBox(
    box: MaterialBox,
    sources: KeyedResources<String, Source>,
    navigate: (AppRoute) -> Unit,
    placeholder: String,
    modifier: Modifier = Modifier,
    label: String? = null,
    submitLabel: String? = null,
    note: String? = null,
    guest: Boolean = false,
    allowance: AllowanceResponse? = null,
    error: @Composable () -> Unit,
) = MaterialField(box, sources, navigate, modifier, guest, allowance, error) { field ->
    GoalBox(
        state = box.words,
        onSubmit = { field.submit() },
        canSubmitEmpty = box.composer.hasSendable,
        isSubmitting = box.isBusy,
        leading = field.attach,
        attachments = field.chips,
        onPasteMaterial = field.paste,
        onReceiveFiles = field.receive,
        placeholder = placeholder,
        label = label,
        submitLabel = submitLabel,
        note = note,
    )
}

/** What a field that draws a [MaterialBox] takes from it; [attach] is null at the upload limit, and [chips] with nothing added. */
class MaterialFieldParts(
    val submit: () -> Unit,
    val attach: (@Composable () -> Unit)?,
    val chips: (@Composable () -> Unit)?,
    val paste: (PastedMaterial) -> Boolean,
    val receive: (List<Uri>) -> Unit,
)

/** [box] drawn as any [field]: what shows under it, and the sheet a pasted text opens. */
@Composable
fun MaterialField(
    box: MaterialBox,
    sources: KeyedResources<String, Source>,
    navigate: (AppRoute) -> Unit,
    modifier: Modifier = Modifier,
    guest: Boolean = false,
    allowance: AllowanceResponse? = null,
    error: @Composable () -> Unit,
    field: @Composable (MaterialFieldParts) -> Unit,
) {
    val language = currentLocale().language
    val composer = box.composer
    val resolver = LocalContext.current.contentResolver
    val uploads = composer.shownUploads(allowance)
    // At the upload limit the paperclip leaves the box: the limit shows under it, untapped.
    val canUpload = composer.canUpload(uploads)
    var openText by rememberSaveable { mutableStateOf<String?>(null) }

    Column(modifier, verticalArrangement = Arrangement.spacedBy(12.dp)) {
        val shown = followedChips(sources, composer.chips, box.gone)
        field(
            MaterialFieldParts(
                submit = { box.submit(language) },
                attach =
                    if (canUpload) {
                        {
                            AttachButton(
                                onFile = { file, preview -> box.addFile(file, language, preview, guest) },
                                enabled = !composer.isFull,
                            )
                        }
                    } else {
                        null
                    },
                chips =
                    if (shown.isNotEmpty()) {
                        {
                            Box {
                                MaterialChips(shown, onRemove = box::remove, onOpen = { openText = it })
                                ComposerAnnouncements(composer)
                            }
                        }
                    } else {
                        null
                    },
                paste = { box.paste(it, canUpload, language) },
                receive = { uris ->
                    box.receivePictures(uris.map { resolver.picked(it) to it.toString() }, canUpload, language, guest)
                },
            ),
        )

        box.held?.let { held ->
            // Sent once the material on its way is added, so it all goes together.
            if (!composer.isAdding) LaunchedEffect(held) { box.sendHeld(language) }
        }

        ComposerNotes(
            composer,
            uploads,
            canAttach = true,
            signUpAsked = false,
            onCreateAccount = { navigate(AppRoute.Login) },
            onSubscribe = { navigate(AppRoute.Subscription) },
        )
        UnreadableNote(shown)
        error()
    }

    val open = openText?.let { key -> composer.chips.find { it.key == key && it.text != null } }
    if (openText != null && open == null) LaunchedEffect(openText) { openText = null }
    open?.let { chip ->
        val text = requireNotNull(chip.text)
        val current = box.words.text.trimEnd()
        val fits = (if (current.isBlank()) 0 else current.length + 1) + text.length <= MAX_GOAL_LENGTH
        HeldTextSheet(
            text = text,
            canPutBack = fits && !box.isBusy,
            onPutBack = {
                openText = null
                box.putBack(chip.key)
            },
            onRemove = {
                openText = null
                box.remove(chip.key)
            },
            onDismiss = { openText = null },
        )
    }
}
