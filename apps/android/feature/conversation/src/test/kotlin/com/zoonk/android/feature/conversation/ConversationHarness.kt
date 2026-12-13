package com.zoonk.android.feature.conversation

import android.Manifest
import android.app.Activity
import android.app.Application
import androidx.activity.ComponentActivity
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.test.junit4.ComposeContentTestRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.unit.dp
import androidx.test.core.app.ApplicationProvider
import com.zoonk.android.R
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.WritingRuns
import com.zoonk.android.data.Written
import com.zoonk.android.data.apiHttpClient
import com.zoonk.android.data.recode
import com.zoonk.android.data.writingWaits
import com.zoonk.android.feature.audio.AudioOutput
import com.zoonk.android.feature.audio.PlaybackEnd
import com.zoonk.android.feature.audio.SpeechPlayer
import com.zoonk.android.feature.audio.VoiceFiles
import com.zoonk.android.feature.livecall.FakeCallClient
import com.zoonk.android.feature.livecall.FakeTransport
import com.zoonk.android.feature.livecall.LiveCall
import com.zoonk.android.feature.livecall.LiveServerEvent
import com.zoonk.android.feature.livecall.OngoingCalls
import com.zoonk.android.feature.tutor.TutorScope
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.characters.Buddy
import com.zoonk.android.ui.characters.BuddyCrop
import com.zoonk.android.ui.characters.BuddyLook
import com.zoonk.android.ui.components.OutlinedIconButton
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.ApiJson
import com.zoonk.api.models.CallPage
import com.zoonk.api.models.CallPreparation
import com.zoonk.api.models.CompletedLanguageConversation
import com.zoonk.api.models.LanguageCheckpointCall
import com.zoonk.api.models.LanguageConversation
import com.zoonk.api.models.LanguageConversationCompletionInput
import com.zoonk.api.models.LanguageConversationIntro
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.map
import org.robolectric.Shadows.shadowOf
import java.io.File
import java.util.UUID

internal fun ComponentActivity.refuseMicrophone(asksAgain: Boolean) {
    shadowOf(packageManager).setShouldShowRequestPermissionRationale(Manifest.permission.RECORD_AUDIO, asksAgain)
    // Deliver through Activity so it releases the pending permission request before a retry.
    val activity = shadowOf(this)
    activity.receiveResult(activity.nextStartedActivityForResult.intent, Activity.RESULT_CANCELED, null)
}

/** A conversation screen on fake API reads, a fake call client and fake peers, with the microphone allowed. */
internal class ConversationHarness {
    val id: UUID = UUID.fromString("00000000-0000-4000-8000-0000000000c1")
    val api = FakeConversationApi(conversation(id))
    val client = FakeCallClient()
    val transports = mutableListOf<FakeTransport>()
    val transport get() = transports.last()
    var closed = 0
        private set
    val opened = mutableListOf<AppRoute>()
    val context: Application = ApplicationProvider.getApplicationContext()
    val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)
    private val session = FakeSession(AuthenticatedSession("ana", "token-a", "local-a"))
    val runs = WritingRuns()
    val store = ConversationStore(api, AppCache(session, scope), writingWaits(runs, session))
    val exits =
        object : ConversationExits {
            override fun close() {
                closed++
            }

            override fun open(route: AppRoute) {
                opened += route
            }
        }
    private val speech by lazy { silentSpeech(context, session, scope) }

    /** The buddy's button, which its own feature draws: here its look for a learner without a buddy face. */
    var ask: @Composable (TutorScope.Call) -> Unit = { AskStandIn() }
    private val models = mutableMapOf<UUID, ConversationViewModel>()
    val ongoing = OngoingCalls(context, scope)
    private val prep = MemoryPrepTimes()

    init {
        shadowOf(context).grantPermissions(Manifest.permission.RECORD_AUDIO)
    }

    fun model(conversationId: UUID = id): ConversationViewModel =
        models.getOrPut(conversationId) {
            ConversationViewModel(
                conversationId = conversationId,
                store = store,
                newCall = { task, soFar ->
                    LiveCall(
                        task,
                        client,
                        { microphone, signals -> FakeTransport(microphone, signals).also(transports::add) },
                        scope,
                        soFar = soFar,
                    )
                },
                ongoing = ongoing,
                timeZone = { "Europe/Madrid" },
                prep = prep,
                scope = scope,
            )
        }

    @Composable
    fun Conversation(
        conversationId: UUID = id,
        startWith: Boolean? = null,
        expected: LanguageConversationIntro? = null,
    ) = ConversationContent(model(conversationId), speech, exits, ask, startWith, expected = expected)

    fun show(
        compose: ComposeContentTestRule,
        dark: Boolean = false,
    ) {
        compose.setContent { ZoonkTheme(darkTheme = dark) { Conversation() } }
    }

    fun goLive(compose: ComposeContentTestRule) {
        compose.onNodeWithText(appString(R.string.conversation_call, "Lucía")).performClick()
        compose.waitForIdle()
        transport.onEvent(LiveServerEvent.Started)
        compose.waitForIdle()
    }
}

/** The `:app` module's buddy button as a learner with Zu sees it: the call screens can't depend on the real one. */
@Composable
private fun AskStandIn() {
    OutlinedIconButton(onClick = {}, modifier = Modifier.semantics { contentDescription = "Ask Zu about this call" }) {
        Buddy(BuddyLook(), Modifier.size(24.dp), crop = BuddyCrop.Face)
    }
}

private fun silentSpeech(
    context: Application,
    session: FakeSession,
    scope: CoroutineScope,
) = SpeechPlayer(
    clips = { _, _, _, _ -> error("No clips in these tests") },
    files = VoiceFiles(File(context.cacheDir, "voice-clips"), apiHttpClient(), { false }, session),
    output = SilentOutput,
    sessions = session,
    scope = scope,
)

private object SilentOutput : AudioOutput {
    override suspend fun play(
        file: File,
        rate: Float,
        onStart: () -> Unit,
    ) = PlaybackEnd.Stopped

    override fun stop() = Unit
}

internal class FakeConversationApi(
    var stored: LanguageConversation,
) : ConversationApi {
    var preview =
        CallPage(
            call =
                ApiJson.decodeFromString(
                    """{"character":null,"defaultMinutes":3,"limit":null,"minutes":[1,2,3],"paused":false,"plusMinutes":[5]}""",
                ),
            conversationId = null,
            intro = stored.recode<LanguageConversation, LanguageConversationIntro>(),
            plusRequired = false,
            previewId = UUID.randomUUID(),
            title = stored.title,
            topics = listOf("Order a drink"),
        )
    val reads = mutableListOf<CallPreparation>()
    val preparations = mutableListOf<CallPreparation>()
    var readFailure: ApiException? = null

    override suspend fun page(
        session: AuthenticatedSession?,
        source: CallPreparation,
    ): CallPage {
        reads += source
        readFailure?.let { throw it }
        return preview
    }

    override suspend fun prepare(
        session: AuthenticatedSession,
        input: CallPreparation,
    ): Written<CallPage> {
        preparations += input
        startGate?.await()
        startRefusal?.let { throw it }
        if (input.blockId != null) checkpoint = checkpointIntro()
        return writings.removeFirstOrNull()?.let { Written.Writing(it) } ?: Written.Ready(preview)
    }

    val completions = mutableListOf<LanguageConversationCompletionInput>()
    var checkpoint: LanguageCheckpointCall = checkpointIntro()
    var checkpointReads = 0
    val starts = mutableListOf<CallRequest>()

    /** The API's refusal of the next start, as `ApiException`. */
    var startRefusal: ApiException? = null

    /** Holds the next starts until it completes. */
    var startGate: CompletableDeferred<Unit>? = null

    /** Runs the next starts answer with, one each, before the call is written. */
    val writings = ArrayDeque<String>()

    override suspend fun conversation(
        session: AuthenticatedSession?,
        id: UUID,
    ) = stored

    override suspend fun checkpointCall(
        session: AuthenticatedSession?,
        blockId: UUID,
    ): LanguageCheckpointCall {
        checkpointReads++
        readFailure?.let { throw it }
        return checkpoint
    }

    override suspend fun start(
        session: AuthenticatedSession,
        request: CallRequest,
    ): Written<UUID> {
        starts += request
        startGate?.await()
        startRefusal?.let { throw it }
        return writings.removeFirstOrNull()?.let { Written.Writing(it) } ?: Written.Ready(stored.id)
    }

    override suspend fun complete(
        session: AuthenticatedSession,
        id: UUID,
        input: LanguageConversationCompletionInput,
    ): CompletedLanguageConversation {
        completions += input
        return completed(stored)
    }
}

internal fun conversation(id: UUID): LanguageConversation =
    ApiJson.decodeFromString(conversationJson(id, locked = false, LanguageConversation.Kind.PRACTICE, result = null))

private val CALL_RESULT =
    """
    {"brainPower":12,"passed":true,"spokenSeconds":2,"stars":2,"feedback":{"kind":"call","encouragement":"You did well.",
    "wentWell":["Un café, por favor"],"improve":{"said":"Un café","better":"Un café, por favor","why":"Add please."},"missedGoals":[],"pronunciation":[]}}
    """.trimIndent()

private fun completed(conversation: LanguageConversation): CompletedLanguageConversation {
    val json = conversationJson(conversation.id, conversation.locked, conversation.kind, CALL_RESULT, met = true)
    return ApiJson
        .decodeFromString<CompletedLanguageConversation>(
            json.dropLast(1) + ""","ceremony":null,"certificates":[],"missionMoment":null,"reached":{"energy":null,"level":null}}""",
        ).copy(unit = conversation.unit, goalId = conversation.goalId)
}

private fun conversationJson(
    id: UUID,
    locked: Boolean,
    kind: LanguageConversation.Kind,
    result: String?,
    met: Boolean = false,
) = """
    {"character":{"name":"Lucía","place":"Café in Madrid","role":"Waiter"},"exam":null,"examTask":null,"goalId":null,
    "hintMeanings":["I’d like a coffee"],"hints":["Quería un café"],"id":"$id","kind":"${kind.value}","level":"A2","locked":$locked,"minutes":3,
    "objectives":[{"description":"Say what you'd like","label":"Ask for a coffee","met":$met},{"description":"Ask what it costs","label":"Ask the price","met":false}],
    "openingLine":"¡Hola!","result":$result,"runningMockId":null,"situation":"You're at a café.","status":"${if (result == null) "ready" else "completed"}",
    "targetLanguage":"es","title":"Order at the café","unit":null}
    """.trimIndent()

private fun checkpointIntro(): LanguageCheckpointCall =
    ApiJson.decodeFromString(
        """
        {"status":"notStarted","intro":{"character":{"name":"Lucía","place":"Café in Madrid","role":"Waiter"},
        "exam":null,"examTask":null,"kind":"checkpoint","level":"A2","minutes":3,
        "objectives":[{"description":"Say what you'd like","label":"Ask for a coffee","met":false}],
        "situation":"You're at a café.","targetLanguage":"es","title":"Order at the café"}}
        """.trimIndent(),
    )

internal fun checkpointStatus(json: String): LanguageCheckpointCall = ApiJson.decodeFromString(json)

private class MemoryPrepTimes : PrepTimes {
    private val starts = kotlinx.coroutines.flow.MutableStateFlow<Map<UUID, Long>>(emptyMap())

    override fun startedAt(card: UUID) = starts.map { it[card] }

    override suspend fun start(
        card: UUID,
        at: Long,
    ) {
        starts.value += card to at
    }
}

private val EXAM_GOAL: UUID = UUID.fromString("00000000-0000-4000-8000-0000000000e1")

/** An exam task's conversation, with [result] once graded. */
internal fun examConversation(
    id: UUID,
    result: String,
): LanguageConversation =
    ApiJson.decodeFromString(
        """
        {"character":{"name":"Marta","place":"Instituto Cervantes","role":"Examiner"},"exam":null,
        "examTask":${com.zoonk.android.feature.speaking.EXAM_TASK},
        "goalId":"$EXAM_GOAL","hints":[],"id":"$id","kind":"examSpeaking","level":"B2","locked":false,"minutes":7,"objectives":[],
        "openingLine":"Buenos días.","result":$result,"runningMockId":null,"situation":"An exam room.","status":"completed",
        "targetLanguage":"es","title":"Valorar propuestas","unit":null}
        """.trimIndent(),
    )

internal fun checkpointModel(
    block: UUID,
    store: ConversationStore,
) = CallPageModel(CallPreparation(kind = CallPreparation.Kind.CHECKPOINT, blockId = block), store)

internal fun previewModel(store: ConversationStore) =
    CallPageModel(CallPreparation(kind = CallPreparation.Kind.PRACTICE, chapterId = UUID.randomUUID()), store)
