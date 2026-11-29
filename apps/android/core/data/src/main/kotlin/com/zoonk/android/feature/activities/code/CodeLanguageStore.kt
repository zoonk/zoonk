package com.zoonk.android.feature.activities.code

import com.zoonk.android.data.ApiClients
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.Audience
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.perform
import com.zoonk.android.data.value
import com.zoonk.api.ApiJson
import com.zoonk.api.models.CodeLanguageCatalog
import com.zoonk.api.models.CodeLanguageCatalogLanguagesInner
import com.zoonk.api.models.CodeLanguageCatalogLanguagesInnerSyntax
import com.zoonk.api.models.CodeLanguageCatalogLanguagesInnerSyntaxStringsInner
import com.zoonk.api.models.PlayableLibraryStepAnyOfCodeLanguage
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch
import kotlinx.serialization.ExperimentalSerializationApi
import kotlinx.serialization.json.decodeFromStream
import kotlin.time.Duration.Companion.days

typealias CodeLanguage = CodeLanguageCatalogLanguagesInner
typealias SyntaxProfile = CodeLanguageCatalogLanguagesInnerSyntax
typealias SyntaxString = CodeLanguageCatalogLanguagesInnerSyntaxStringsInner

/** A code runner or tracer step's language as the server describes it: its name, its default file name and where it runs. */
typealias CodeLanguageDescriptor = PlayableLibraryStepAnyOfCodeLanguage

/** Core's code language catalog: each language's name, the names a fence gives it, and how its code colors. */
class CodeLanguages(
    val languages: List<CodeLanguage>,
) {
    private val byName = languages.flatMap { language -> (listOf(language.id) + language.aliases).map { it to language } }.toMap()

    /** Core's `findLanguage`: [name] is a language's id or a fence's name for it, in any case. */
    fun find(name: String?): CodeLanguage? = byName[name?.lowercase()]

    companion object {
        /** The catalog this build shipped with, which `pnpm openapi:generate` writes; it colors code before and without a refresh. */
        @OptIn(ExperimentalSerializationApi::class)
        val Bundled: CodeLanguages by lazy {
            val stream = checkNotNull(CodeLanguages::class.java.getResourceAsStream("/com/zoonk/api/code-languages.json"))
            CodeLanguages(stream.use { ApiJson.decodeFromStream(CodeLanguageCatalog.serializer(), it) }.languages)
        }
    }
}

fun interface CodeLanguageApi {
    suspend fun catalog(): CodeLanguageCatalog
}

class LiveCodeLanguageApi(
    private val api: ApiClients,
) : CodeLanguageApi {
    override suspend fun catalog() = perform { api.clients(null).code.listCodeLanguages() }
}

/**
 * The code language catalog, the same for everyone. Code colors by the bundled one at once; the app asks the server for a
 * newer one at launch and again, once, when code names a language it doesn't know. A failed ask keeps what colors now, so
 * opening, editing and running never wait for it.
 */
class CodeLanguageStore(
    private val api: CodeLanguageApi,
    cache: AppCache,
    private val scope: CoroutineScope,
) {
    private val remote = cache.resource(Audience.Everyone, maxAge = 1.days) { CodeLanguages(api.catalog().languages) }
    private var askedForUnknown = false

    /** The server's catalog once it answers; until then, or if it can't, listings color by [CodeLanguages.Bundled]. */
    val catalog: StateFlow<LoadState<CodeLanguages>> = remote.state

    fun refresh() {
        scope.launch { remote.refresh() }
    }

    /** Code named [name], which the current catalog doesn't know: a newer catalog may, so the first such name asks for one. */
    fun noteUnknown(name: String) {
        val known =
            remote.state.value.value
                ?.find(name) != null
        if (askedForUnknown || known) return
        askedForUnknown = true
        refresh()
    }
}
