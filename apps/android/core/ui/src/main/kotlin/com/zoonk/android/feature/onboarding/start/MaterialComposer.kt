package com.zoonk.android.feature.onboarding.start

import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.foundation.text.input.clearText
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.zoonk.android.data.Resource
import com.zoonk.android.data.Visit
import com.zoonk.android.feature.onboarding.AttachedSource
import com.zoonk.android.feature.onboarding.MAX_PASTED_TEXT_LENGTH
import com.zoonk.android.feature.onboarding.MaterialKind
import com.zoonk.android.feature.onboarding.OnboardingStore
import com.zoonk.android.feature.onboarding.PastedMaterial
import com.zoonk.android.feature.onboarding.PickedFile
import com.zoonk.android.feature.onboarding.Refusal
import com.zoonk.android.feature.onboarding.WriteOutcome
import com.zoonk.android.feature.onboarding.canAttachMaterial
import com.zoonk.android.feature.onboarding.linkHost
import com.zoonk.android.feature.onboarding.pastedMaterial
import com.zoonk.android.feature.onboarding.pastedTitle
import com.zoonk.api.models.AllowanceResponse
import com.zoonk.api.models.OnboardingDraftSource
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.serialization.Serializable
import java.time.Instant
import java.util.UUID

/**
 * One piece of material in a goal box. Files, photos and an account's links are registered as they're added ([source]
 * once they are); pasted text, and a guest's link, stay on the device ([text], [url]) until the goal is sent. A guest's
 * material past what a guest can add ([overBound]: `pages`, `characters` or `size`) stays as a chip that says so, and is
 * never sent.
 */
@Immutable
data class MaterialChip(
    val key: String,
    val kind: MaterialKind,
    val title: String,
    val source: AttachedSource? = null,
    val text: String? = null,
    val url: String? = null,
    val preview: String? = null,
    val adding: Boolean = false,
    val overBound: String? = null,
) {
    /** Still only on this device: sent with the goal, registered first. */
    val held get() = source == null && !adding && overBound == null
}

/**
 * A chip as saved state keeps it across a reclaimed process: registered material with its [source], and held material
 * by its key, its text or address kept on the device by the store's `heldTexts`. One still being added isn't kept.
 */
@Serializable
data class KeptChip(
    val key: String,
    val kind: MaterialKind,
    val title: String,
    val source: AttachedSource? = null,
    val overBound: String? = null,
)

/** Why the last paste or picture wasn't added: a text past what one piece holds, or one piece past a goal's. */
enum class ComposerRefusal { TooLong, Full }

/** A refusal, numbered so the same one twice is announced twice. */
@Immutable
data class ComposerNote(
    val refusal: ComposerRefusal,
    val count: Int,
)

/**
 * The material in a goal box, shared by Start and the study request on Learn. Its requests belong to the host's [visit];
 * [onSaved] gets the box's chips after each change, for the host's saved state to keep across a reclaimed process. Held
 * text and links are kept on the device until they're registered or leave the box, since a paste can be 200,000
 * characters, past what saved state carries; [restored] chips that were held show as being added until they're read back.
 */
@Stable
class MaterialComposer(
    private val store: OnboardingStore,
    private val scope: CoroutineScope,
    private val visit: Visit,
    val capacity: Int = MAX_GOAL_SOURCES,
    restored: List<KeptChip> = emptyList(),
    private val onSaved: (List<KeptChip>) -> Unit = {},
) {
    var chips by mutableStateOf(restored.map(::chipOf))
        private set

    private val heldTexts = store.heldTexts

    /** Keys of the held chips whose text or address [heldTexts] keeps. */
    private val onDevice = restored.filter { it.source == null && it.overBound == null }.mapTo(mutableSetOf()) { it.key }

    init {
        onDevice.forEach { key ->
            scope.launch {
                val kept = heldTexts.read(key)
                set(
                    chips.mapNotNull { chip ->
                        when {
                            chip.key != key -> chip
                            kept == null -> null
                            chip.kind == MaterialKind.Link -> chip.copy(url = kept, adding = false)
                            else -> chip.copy(text = kept, adding = false)
                        }
                    },
                )
            }
        }
    }

    private val failed = visit.outcome<WriteOutcome<*>>()

    val failure: WriteOutcome<*>? get() = failed.value

    var note by mutableStateOf<ComposerNote?>(null)
        private set

    private var notes by mutableIntStateOf(0)

    /** What was added last, for screen readers to hear. */
    var added by mutableStateOf<MaterialChip?>(null)
        private set

    val isAdding get() = chips.any { it.adding }

    val isFull get() = chips.size >= capacity

    val sourceIds get() = chips.mapNotNull { it.source?.id }

    /** Material that goes when the box is sent: anything but a guest's material past their bounds. */
    val hasSendable get() = chips.any { it.overBound == null }

    /** A guest's material past their bounds, which an account would add. */
    val overBound get() = chips.count { it.overBound != null }

    /** A file, photo or link: what counts against uploads. */
    val hasUpload get() = chips.any { it.counts }

    private var uploads by mutableStateOf(emptySet<String>())
    val landedUploads get() = uploads.size

    /** Files and links being added now; each counts as an upload from the moment it starts. */
    var addingUploads by mutableIntStateOf(0)
        private set

    /** Follow fresh reads from the first upload, even if its response was lost. */
    internal var allowance by mutableStateOf<Resource<AllowanceResponse>?>(null)
        private set

    /** Until an upload limit's day comes, the last refusal keeps files and links out. */
    val uploadsOpen get() = failure.canAttachMaterial(Instant.now())

    /**
     * Takes a paste the box doesn't keep as words; false leaves it in the box. A lone link that can't be added
     * ([canUpload], or no room) stays words while it fits them, and is held as text when it doesn't, so it's never cut;
     * a long text past what's allowed is refused whole, the box untouched.
     */
    fun paste(
        material: PastedMaterial,
        hasAccount: Boolean,
        canUpload: Boolean,
        language: String,
    ): Boolean =
        when (material) {
            PastedMaterial.Inline -> {
                false
            }

            is PastedMaterial.Link -> {
                when {
                    !isFull && hasAccount && canUpload -> {
                        true.also { addLink(material.url, language) }
                    }

                    !isFull && !hasAccount -> {
                        true.also {
                            hold(
                                MaterialChip(newKey(), MaterialKind.Link, linkHost(material.url), url = material.url),
                            )
                        }
                    }

                    material.fits -> {
                        false
                    }

                    else -> {
                        paste(PastedMaterial.Text(material.url), hasAccount, canUpload, language)
                    }
                }
            }

            is PastedMaterial.Text -> {
                when {
                    material.text.length > MAX_PASTED_TEXT_LENGTH -> refuse(ComposerRefusal.TooLong)
                    isFull -> refuse(ComposerRefusal.Full)
                    else -> hold(MaterialChip(newKey(), MaterialKind.Text, pastedTitle(material.text), text = material.text))
                }
                true
            }
        }

    /**
     * [paste] in a box whose [words] are the material: a paste that becomes a chip takes them with it, where it landed
     * among them. A keyboard's paste arrives inside the field's edit, which puts the words back as it ends, so they're
     * cleared once it has.
     */
    fun pasteOverWords(
        words: TextFieldState,
        material: PastedMaterial,
        hasAccount: Boolean,
        canUpload: Boolean,
        language: String,
    ): Boolean {
        val before = chips.size
        val taken = paste(words.with(material), hasAccount, canUpload && uploadsOpen, language)
        if (chips.size > before) scope.launch(Dispatchers.Main) { words.clearText() }
        return taken
    }

    /**
     * A picked or pasted file. Its chip shows while it's added, and leaves if it can't be; a [guest]'s file over their size
     * is caught before it's sent, and one past their bounds stays, saying so.
     */
    fun addFile(
        file: PickedFile,
        language: String,
        preview: String? = null,
        guest: Boolean = false,
    ) {
        if (isFull) {
            refuse(ComposerRefusal.Full)
            return
        }
        val photo = file.mimeType?.startsWith("image/") == true
        add(MaterialChip(newKey(), if (photo) MaterialKind.Photo else MaterialKind.File, file.name, preview = preview, adding = true)) {
            store.attachFile(file, language, guest = guest)
        }
    }

    fun addLink(
        url: String,
        language: String,
    ) = add(MaterialChip(newKey(), MaterialKind.Link, linkHost(url), url = url, adding = true)) { store.attachLink(url, language) }

    /** A refusal the host says out loud, such as a picture past what a goal holds. */
    fun refuse(refusal: ComposerRefusal) {
        notes++
        note = ComposerNote(refusal, notes)
    }

    fun remove(key: String) {
        note = null
        set(chips.filterNot { it.key == key })
    }

    /**
     * A held text back in [words], on a line of its own after them, its line breaks kept, as main's box puts it back; the
     * sheet offers it only while both fit.
     */
    fun putBack(
        key: String,
        words: TextFieldState,
    ) {
        val text = chips.find { it.key == key }?.text ?: return
        remove(key)
        words.edit {
            val typed = toString().trimEnd()
            replace(0, length, if (typed.isBlank()) text else "$typed\n$text")
        }
    }

    /**
     * Registers what's held on the device, in order, so the goal can go with every piece; false when one couldn't be,
     * which stays held and says why. What was registered before it stays registered. A piece taken out of the box while
     * it's registered neither goes with the goal nor stops it.
     */
    suspend fun registerHeld(language: String): Boolean {
        val started = visit.number
        failed.clear()
        for (chip in chips.filter { it.held }) {
            if (chips.none { it.key == chip.key }) continue
            val outcome =
                when {
                    chip.text != null -> store.attachText(chip.text, language, title = chip.title.ifBlank { null })
                    chip.url != null -> store.attachLink(chip.url, language)
                    else -> continue
                }
            if (chip.counts && outcome is WriteOutcome.Done) uploads += outcome.value.id
            val bound = outcome.guestBound
            when {
                outcome == WriteOutcome.Obsolete -> {
                    return false
                }

                chips.none { it.key == chip.key } -> {
                    continue
                }

                bound != null -> {
                    markOverBound(chip.key, bound)
                }

                outcome is WriteOutcome.Done -> {
                    val source = outcome.value.copy(kind = chip.kind, title = outcome.value.title.ifBlank { chip.title })
                    set(chips.map { if (it.key == chip.key) chip.copy(key = source.id, source = source) else it })
                }

                else -> {
                    failed.send(started, outcome)
                    return false
                }
            }
        }
        // A file added while the text was registered that couldn't be: nothing goes without it.
        return failure == null
    }

    /** A draft's material back in the box; what this visit added keeps what only the device knows, such as its text. */
    fun restore(sources: List<OnboardingDraftSource>) {
        val known = chips.filter { it.source != null }.associateBy { it.key }
        set(
            sources.map { draft ->
                val id = draft.id.toString()
                val source = AttachedSource(id, draft.title, draft.readStatus)
                known[id]?.let { it.copy(source = it.source?.copy(readStatus = draft.readStatus)) } ?: chipOf(source)
            },
        )
    }

    /** Registered material put in the box as it is, as a screenshot shows it. */
    fun show(sources: List<AttachedSource>) = set(sources.map(::chipOf))

    /** Another learner's box starts empty. */
    fun clear() {
        note = null
        added = null
        failed.clear()
        set(emptyList())
    }

    fun clearFailure() {
        note = null
        failed.clear()
    }

    private fun hold(chip: MaterialChip) {
        note = null
        added = chip
        (chip.text ?: chip.url)?.let { heldTexts.keep(chip.key, it) }
        onDevice += chip.key
        set(chips + chip)
    }

    private fun add(
        chip: MaterialChip,
        register: suspend () -> WriteOutcome<AttachedSource>,
    ) {
        note = null
        failed.clear()
        set(chips + chip)
        val started = visit.number
        allowance = store.allowance
        addingUploads++
        scope.launch {
            val outcome =
                try {
                    register()
                } finally {
                    addingUploads--
                }
            if (outcome is WriteOutcome.Done) uploads += outcome.value.id
            // Taken out while it was added: its answer, or its failure, belongs to nothing in the box now.
            if (chips.none { it.key == chip.key }) return@launch
            when (outcome) {
                is WriteOutcome.Done -> {
                    val source = outcome.value.copy(kind = chip.kind)
                    // Adding what's already there again reads it again: one chip stays, with the new answer. A file keeps
                    // the name the learner picked, so its chip doesn't change width; a link takes its page's title.
                    val title = if (chip.kind == MaterialKind.Link) source.title.ifBlank { chip.title } else chip.title
                    val placed = chip.copy(key = source.id, title = title, source = source, adding = false)
                    set(chips.filterNot { it.key == source.id }.map { if (it.key == chip.key) placed else it })
                    added = placed
                }

                WriteOutcome.Obsolete -> {
                    set(chips.filterNot { it.key == chip.key })
                }

                else -> {
                    val bound = outcome.guestBound
                    if (bound != null) {
                        markOverBound(chip.key, bound)
                    } else {
                        set(chips.filterNot { it.key == chip.key })
                        failed.send(started, outcome)
                    }
                }
            }
        }
    }

    /** A guest's material past their bounds stays, marked with what it's past; only its chip is kept, never its text. */
    private fun markOverBound(
        key: String,
        bound: String,
    ) = set(chips.map { if (it.key == key) it.copy(adding = false, overBound = bound) else it })

    private fun set(next: List<MaterialChip>) {
        val staying = next.filter { it.held || it.adding }.map { it.key }.toSet()
        onDevice.filterNot { it in staying }.forEach(heldTexts::forget)
        onDevice.retainAll(staying)
        chips = next
        onSaved(next.mapNotNull { it.kept() })
    }

    /** The box goes with its view model: what it held on the device goes too. */
    fun close() = onDevice.forEach(heldTexts::forget)

    private fun MaterialChip.kept() =
        when {
            source != null -> KeptChip(key, kind, title, source)
            overBound != null -> KeptChip(key, kind, title, overBound = overBound)
            key in onDevice -> KeptChip(key, kind, title)
            else -> null
        }

    private fun newKey() = UUID.randomUUID().toString()
}

/** The words as [material] pasted among them would leave them, read again as one paste in their place. */
private fun TextFieldState.with(material: PastedMaterial): PastedMaterial {
    val pasted =
        when (material) {
            PastedMaterial.Inline -> return material
            is PastedMaterial.Link -> material.url
            is PastedMaterial.Text -> material.text
        }
    val whole = "${text.subSequence(0, selection.min)}$pasted${text.subSequence(selection.max, text.length)}"
    return pastedMaterial(whole, selectionLength = text.length, wordsLength = text.length)
}

/** What a guest's material is past, when the API refused it whole for that. */
private val WriteOutcome<*>.guestBound get() = ((this as? WriteOutcome.Refused)?.refusal as? Refusal.GuestBound)?.bound

/** Pasted text takes none of the learner's uploads; a file, photo or link takes one, unless a guest's was refused whole. */
private val MaterialChip.counts get() = kind != MaterialKind.Text && overBound == null

private fun chipOf(kept: KeptChip) =
    MaterialChip(
        kept.key,
        kept.kind,
        kept.title,
        source = kept.source,
        adding = kept.source == null && kept.overBound == null,
        overBound = kept.overBound,
    )

private fun chipOf(source: AttachedSource) =
    MaterialChip(
        key = source.id,
        kind = source.kind ?: if (source.title.isBlank()) MaterialKind.Text else MaterialKind.File,
        title = source.title,
        source = source,
    )

/** Core's `MAX_GOAL_SOURCES`: a goal is sent with this many at most. */
const val MAX_GOAL_SOURCES = 5
