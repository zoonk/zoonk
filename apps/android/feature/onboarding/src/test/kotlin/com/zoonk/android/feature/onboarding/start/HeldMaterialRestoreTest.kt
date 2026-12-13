package com.zoonk.android.feature.onboarding.start

import android.os.Bundle
import android.os.Parcel
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModelStore
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.SignInResult
import com.zoonk.android.feature.onboarding.FakeOnboardingApi
import com.zoonk.android.feature.onboarding.FileHeldTexts
import com.zoonk.android.feature.onboarding.MAX_PASTED_TEXT_LENGTH
import com.zoonk.android.feature.onboarding.MaterialKind
import com.zoonk.android.feature.onboarding.OnboardingStore
import com.zoonk.android.feature.onboarding.PastedMaterial
import com.zoonk.android.feature.onboarding.UPLOAD_ID
import com.zoonk.api.models.CreateUploadRequest
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.junit.runner.RunWith
import java.util.UUID

/**
 * Material a goal box holds on the device (a paste, a guest's link) comes back with the learner's words when the OS
 * reclaims the process, and goes once it's registered or the box is left.
 */
@OptIn(ExperimentalCoroutinesApi::class)
@RunWith(AndroidJUnit4::class)
class HeldMaterialRestoreTest {
    @get:Rule
    val folder = TemporaryFolder()

    private val api = FakeOnboardingApi()
    private val models = ViewModelStore()
    private val session = FakeSession(AuthenticatedSession("ana", "token-a", "local-a"))
    private val syllabus = "BIO 110 — Introductory Biology\n" + "w".repeat(MAX_PASTED_TEXT_LENGTH - 31)
    private val link = "https://openstax.org/books/biology-2e"

    /** A store as a new process makes it, over the same files. */
    private fun TestScope.store(scope: CoroutineScope = backgroundScope) =
        OnboardingStore(
            api,
            AppCache(session, scope),
            session,
            heldTexts = FileHeldTexts(folder.root, scope, StandardTestDispatcher(testScheduler)),
        ) { SignInResult.SignedIn }

    /** Each process's view model is its own: a reclaimed process never clears the one before it. */
    private fun start(
        store: OnboardingStore,
        handle: SavedStateHandle = SavedStateHandle(),
    ) = StartGoalViewModel(store, handle, null, null, null).also { models.put("start-${UUID.randomUUID()}", it) }

    /** Saved state as the OS keeps it for a reclaimed process: written to a parcel and read back. */
    private fun reclaimed(handle: SavedStateHandle): Pair<SavedStateHandle, Int> {
        val parcel = Parcel.obtain()
        try {
            parcel.writeBundle(handle.savedStateProvider().saveState())
            val size = parcel.dataSize()
            parcel.setDataPosition(0)
            val saved = requireNotNull(parcel.readBundle(javaClass.classLoader))
            return SavedStateHandle.createHandle(saved, Bundle()) to size
        } finally {
            parcel.recycle()
        }
    }

    private fun held(run: suspend TestScope.() -> Unit) =
        runTest {
            Dispatchers.setMain(StandardTestDispatcher(testScheduler))
            try {
                run()
            } finally {
                models.clear()
                Dispatchers.resetMain()
            }
        }

    @Test
    fun aGuestsHeldPasteAndLinkComeBackWithTheirWordsAndGoWithTheGoal() =
        held {
            val handle = SavedStateHandle()
            val before = start(store(), handle)
            before.words.edit { append("test on Friday") }
            assertTrue(before.paste(PastedMaterial.Text(syllabus), hasAccount = false, canUpload = false, language = "en"))
            assertTrue(before.paste(PastedMaterial.Link(link), hasAccount = false, canUpload = false, language = "en"))
            advanceUntilIdle()

            val (saved, size) = reclaimed(handle)
            assertTrue("the paste stays out of saved state ($size bytes)", size < 20_000)
            val after = start(store(), saved)
            advanceUntilIdle()

            assertEquals("test on Friday", after.words.text.toString())
            assertEquals(before.composer.chips, after.composer.chips)
            assertEquals(listOf(MaterialKind.Text, MaterialKind.Link), after.composer.chips.map { it.kind })
            assertTrue(after.composer.chips.all { it.held })

            after.submit(after.words.text.toString(), "en")
            advanceUntilIdle()

            assertEquals(syllabus, (api.attachRequests[0] as CreateUploadRequest.CreateUploadRequestTextValue).value.text)
            assertEquals(link, (api.attachRequests[1] as CreateUploadRequest.CreateUploadRequestLinkValue).value.url.toString())
            assertEquals(List(2) { UUID.fromString(UPLOAD_ID) }, api.understandCalls.single().sourceIds)
            assertTrue("registered material leaves the device", folder.root.listFiles().isNullOrEmpty())
        }

    @Test
    fun aBoxTheLearnerLeftTakesWhatItHeldWithIt() =
        held {
            val vm = start(store())
            vm.paste(PastedMaterial.Text(syllabus), hasAccount = true, canUpload = true, language = "en")
            vm.paste(PastedMaterial.Text("mitosis"), hasAccount = true, canUpload = true, language = "en")
            advanceUntilIdle()
            assertEquals(2, folder.root.listFiles()?.size)

            vm.removeAttached(
                vm.composer.chips
                    .first()
                    .key,
            )
            advanceUntilIdle()
            assertEquals(1, folder.root.listFiles()?.size)

            models.clear()
            advanceUntilIdle()
            assertTrue(folder.root.listFiles().isNullOrEmpty())
        }

    @Test
    fun aGoalSentWhileHeldTextIsReadBackWaitsForIt() =
        held {
            val handle = SavedStateHandle()
            start(store(), handle).paste(PastedMaterial.Text(syllabus), hasAccount = true, canUpload = true, language = "en")
            advanceUntilIdle()

            // The new process lists the chip before its text is read back from the device.
            val after = start(store(), reclaimed(handle).first)
            assertTrue(after.composer.isAdding)
            after.submit("test on Friday", "en")
            assertTrue(api.attachRequests.isEmpty())
            advanceUntilIdle()

            assertFalse(after.composer.isAdding)
            after.sendHeld("en")
            advanceUntilIdle()
            assertEquals(syllabus, (api.attachRequests.single() as CreateUploadRequest.CreateUploadRequestTextValue).value.text)
            assertEquals("test on Friday", api.understandCalls.single().goal)
        }
}
