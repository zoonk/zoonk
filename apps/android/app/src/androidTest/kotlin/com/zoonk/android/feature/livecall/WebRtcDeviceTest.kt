package com.zoonk.android.feature.livecall

import android.media.AudioManager
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import com.zoonk.api.models.LiveCallSdpResponse
import com.zoonk.api.models.LiveCallSdpResponse.Protocol
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeout
import livekit.org.webrtc.DataChannel
import livekit.org.webrtc.IceCandidate
import livekit.org.webrtc.MediaStream
import livekit.org.webrtc.PeerConnection
import livekit.org.webrtc.PeerConnectionFactory
import livekit.org.webrtc.SdpObserver
import livekit.org.webrtc.SessionDescription
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import java.nio.ByteBuffer

/** WebRTC's native library, the offer a model answers and the call audio, which only a device has. */
@RunWith(AndroidJUnit4::class)
class WebRtcDeviceTest {
    private val context = InstrumentationRegistry.getInstrumentation().targetContext
    private val audio = context.getSystemService(AudioManager::class.java)

    @Test
    fun anOfferCarriesTheLearnersAudioAndTheEventsChannel() =
        runBlocking(Dispatchers.Main) {
            val before = audio.mode
            val transport = WebRtcLiveCallTransport(context, microphone = false, LiveCallSignals(onEvent = {}, onLost = {}, onSample = {}))

            val offer = withTimeout(OFFER_TIMEOUT_MS) { transport.makeOffer() }

            assertTrue(offer.contains("m=audio"))
            assertTrue("The events channel needs an SCTP section", offer.contains("m=application"))
            assertTrue(offer.contains("a=sendrecv"))
            assertEquals(AudioManager.MODE_IN_COMMUNICATION, audio.mode)

            transport.close()
            withContext(Dispatchers.Default) { Thread.sleep(SETTLE_MS) }
            assertEquals("Closing gives the call audio back", before, audio.mode)
        }

    @Test
    fun aSecondCallMakesItsOwnPeer() =
        runBlocking(Dispatchers.Main) {
            repeat(2) {
                val transport =
                    WebRtcLiveCallTransport(context, microphone = false, LiveCallSignals(onEvent = {}, onLost = {}, onSample = {}))
                assertTrue(withTimeout(OFFER_TIMEOUT_MS) { transport.makeOffer() }.contains("m=audio"))
                transport.close()
            }
        }

    @Test
    fun theCallHearsAndAnswersOnTheChannelTheOtherSideOpens() =
        runBlocking(Dispatchers.Main) {
            val heard = Channel<LiveCallEvent>(Channel.UNLIMITED)
            val lost = CompletableDeferred<Unit>()
            val signals = LiveCallSignals(onEvent = { heard.trySend(it) }, onLost = { lost.complete(Unit) }, onSample = {})
            val transport = WebRtcLiveCallTransport(context, microphone = false, signals)
            val offer = withTimeout(OFFER_TIMEOUT_MS) { transport.makeOffer() }
            val remote = AnsweringPeer()

            transport.accept(LiveCallSdpResponse(Protocol.GEMINI_LIVE, withTimeout(OFFER_TIMEOUT_MS) { remote.answer(offer) }))
            assertEquals(LiveCallEvent.Connected, withTimeout(CONNECT_TIMEOUT_MS) { heard.receive() })
            assertEquals(LiveCallEvent.TurnStarted, heard.receive())
            assertTrue(transport.say("Say hello."))
            assertEquals(GeminiLiveWire().say("Say hello."), withTimeout(CONNECT_TIMEOUT_MS) { remote.received.await() })

            remote.closeEvents()
            withTimeout(CONNECT_TIMEOUT_MS) { lost.await() }
            transport.close()
            remote.dispose()
        }

    private companion object {
        const val CONNECT_TIMEOUT_MS = 20_000L
        const val OFFER_TIMEOUT_MS = 10_000L
        const val SETTLE_MS = 200L
    }
}

/** Google's side of a call: it answers the offer and sends the events on a channel of its own. */
private class AnsweringPeer {
    val received = CompletableDeferred<String>()
    private val gathered = CompletableDeferred<Unit>()
    private val factory = PeerConnectionFactory.builder().createPeerConnectionFactory()
    private val peer =
        requireNotNull(
            factory.createPeerConnection(
                PeerConnection.RTCConfiguration(emptyList()).apply {
                    sdpSemantics = PeerConnection.SdpSemantics.UNIFIED_PLAN
                    continualGatheringPolicy = PeerConnection.ContinualGatheringPolicy.GATHER_ONCE
                },
                object : PeerConnection.Observer {
                    override fun onIceGatheringChange(state: PeerConnection.IceGatheringState) {
                        if (state == PeerConnection.IceGatheringState.COMPLETE) gathered.complete(Unit)
                    }

                    override fun onSignalingChange(state: PeerConnection.SignalingState) = Unit

                    override fun onIceConnectionChange(state: PeerConnection.IceConnectionState) = Unit

                    override fun onIceConnectionReceivingChange(receiving: Boolean) = Unit

                    override fun onIceCandidate(candidate: IceCandidate) = Unit

                    override fun onIceCandidatesRemoved(candidates: Array<out IceCandidate>) = Unit

                    override fun onAddStream(stream: MediaStream) = Unit

                    override fun onRemoveStream(stream: MediaStream) = Unit

                    override fun onDataChannel(channel: DataChannel) = Unit

                    override fun onRenegotiationNeeded() = Unit
                },
            ),
        )
    private val events = peer.createDataChannel("events", DataChannel.Init())

    suspend fun answer(offer: String): String {
        events.registerObserver(
            object : DataChannel.Observer {
                override fun onStateChange() {
                    if (events.state() == DataChannel.State.OPEN) events.send(DataChannel.Buffer(ByteBuffer.wrap(OPENING), true))
                }

                override fun onMessage(buffer: DataChannel.Buffer) {
                    received.complete(ByteArray(buffer.data.remaining()).also(buffer.data::get).decodeToString())
                }

                override fun onBufferedAmountChange(previousAmount: Long) = Unit
            },
        )
        describe { peer.setRemoteDescription(it, SessionDescription(SessionDescription.Type.OFFER, offer)) }
        describe { peer.setLocalDescription(it) }
        gathered.await()
        return peer.localDescription.description
    }

    fun closeEvents() = events.close()

    fun dispose() {
        events.unregisterObserver()
        events.dispose()
        peer.dispose()
        factory.dispose()
    }

    private suspend fun describe(step: (SdpObserver) -> Unit) {
        val done = CompletableDeferred<Unit>()
        step(
            object : SdpObserver {
                override fun onSetSuccess() {
                    done.complete(Unit)
                }

                override fun onSetFailure(error: String?) {
                    done.completeExceptionally(IllegalStateException(error))
                }

                override fun onCreateSuccess(description: SessionDescription?) = Unit

                override fun onCreateFailure(error: String?) {
                    done.completeExceptionally(IllegalStateException(error))
                }
            },
        )
        done.await()
    }

    private companion object {
        val OPENING =
            """{"events":[{"event_type":"interaction.connected"},{"event_type":"interaction.status_update","status":"in_progress"}]}"""
                .encodeToByteArray()
    }
}
