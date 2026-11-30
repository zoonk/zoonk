package com.zoonk.android.feature.activities.code

import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.value
import com.zoonk.api.models.CodeLanguageCatalog
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.IOException

@OptIn(ExperimentalCoroutinesApi::class)
class CodeLanguageStoreTest {
    private val newLang =
        CodeLanguage(
            aliases = listOf("nl"),
            id = "new-lang",
            name = "New Lang",
            syntax = CodeLanguages.Bundled.find("python")!!.syntax,
        )

    @Test
    fun theFirstNameTheCatalogDoesntKnowAsksForANewerOneOnce() =
        runTest {
            val api = FakeCodeLanguageApi(CodeLanguages.Bundled.languages + newLang)
            val store = store(api)

            store.noteUnknown("new-lang")
            store.noteUnknown("yaml")
            advanceUntilIdle()

            assertEquals(1, api.reads)
            assertEquals(
                "New Lang",
                store.catalog.value.value
                    ?.find("NL")
                    ?.name,
            )
        }

    @Test
    fun aFailedAskLeavesTheBundledCatalogColoring() =
        runTest {
            val store = store(FakeCodeLanguageApi(null))

            store.refresh()
            advanceUntilIdle()

            assertTrue(store.catalog.value is LoadState.Failed)
            assertNull(store.catalog.value.value)
        }

    @Test
    fun aStepTakesItsNameFileAndRunnerFromTheServersDescriptor() {
        val descriptor = CodeLanguageDescriptor(fileName = "main.nl", name = "New Lang", runsOnDevice = false)

        assertEquals(
            ProgramLanguage("new-lang", "New Lang", "main.nl", interpreter = null),
            ProgramLanguage.of("new-lang", descriptor, CodeLanguages.Bundled),
        )
        assertEquals(
            ProgramLanguage("new-lang", "new-lang", fileName = null, interpreter = null),
            ProgramLanguage.of("new-lang", descriptor = null, CodeLanguages.Bundled),
        )
    }

    @Test
    fun onlyTheInterpretersTheAppShipsRunOnTheDevice() {
        val onDevice = CodeLanguageDescriptor(fileName = "main.py", name = "Python", runsOnDevice = true)

        assertEquals(SandboxLanguage.Python, ProgramLanguage.of("python", onDevice, CodeLanguages.Bundled).interpreter)
        assertEquals(SandboxLanguage.JavaScript, ProgramLanguage.of("javascript", descriptor = null, CodeLanguages.Bundled).interpreter)
        assertEquals("Python", ProgramLanguage.of("python", descriptor = null, CodeLanguages.Bundled).name)
        assertNull(ProgramLanguage.of("javascript", onDevice.copy(runsOnDevice = false), CodeLanguages.Bundled).interpreter)
        assertNull(ProgramLanguage.of("lua", onDevice, CodeLanguages.Bundled).interpreter)
    }

    private fun TestScope.store(api: CodeLanguageApi): CodeLanguageStore {
        val scope = CoroutineScope(SupervisorJob() + StandardTestDispatcher(testScheduler))
        return CodeLanguageStore(api, AppCache(FakeSession(AuthenticatedSession("ana", "token-a", "local-a")), scope), scope)
    }
}

private class FakeCodeLanguageApi(
    private val languages: List<CodeLanguage>?,
) : CodeLanguageApi {
    var reads = 0

    override suspend fun catalog(): CodeLanguageCatalog {
        reads++
        return CodeLanguageCatalog(languages ?: throw IOException("offline"))
    }
}
