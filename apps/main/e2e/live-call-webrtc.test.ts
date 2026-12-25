import { type JSHandle, type Page } from "@playwright/test";
import { db, foundRow, tables } from "@zoonk/db";
import { RENTING_SCENARIO } from "@zoonk/testing/fixtures/language";
import { getString } from "@zoonk/utils/json";
import { expect, test } from "./fixtures";
import { createLanguageLearner } from "./language-learner";
import { quietMicrophone } from "./live-peer";
import { openAs } from "./study-flow";

const ANSWER_TIMEOUT_MS = 8000;

type NativePeer = { audio: AudioContext; events: RTCDataChannel | null; pc: RTCPeerConnection };

async function readOffer({ page, sdp }: { page: Page; sdp: string | null }) {
  const response = await page.request.get(`${process.env.LIVE_CALL_TEST_PROVIDER_URL}/sessions`);

  const sessions = (await response.json()) as {
    gptLive: boolean;
    id: string;
    sdp: string | null;
  }[];

  return sessions.find((session) => session.sdp !== null && session.sdp === sdp);
}

/**
 * The model's side of the call, in a real browser: a voice and the call's events, on a channel Google
 * opens itself and GPT-Live takes from the app.
 */
function answerOffer({
  gptLive,
  offer,
  openingLine,
  peer,
}: {
  gptLive: boolean;
  offer: string;
  openingLine: string;
  peer: Page;
}): Promise<JSHandle<NativePeer>> {
  return peer.evaluateHandle(
    async ({ gpt, line, sdp, timeoutMs }) => {
      const pc = new RTCPeerConnection();
      const audio = new AudioContext();
      const voice = audio.createOscillator();
      const output = audio.createMediaStreamDestination();
      voice.connect(output);
      voice.start();
      await audio.resume();

      for (const track of output.stream.getAudioTracks()) {
        pc.addTrack(track, output.stream);
      }

      const native = { audio, events: null as RTCDataChannel | null, pc };
      const send = (event: object) => native.events?.send(JSON.stringify(event));

      const speak = () => {
        if (gpt) {
          const said = { delta: line, end_ms: 1000, start_ms: 0 };
          send({ ...said, type: "session.output_transcript.delta" });
          return;
        }

        send({ event_type: "interaction.status_update", status: "in_progress" });

        send({
          events: [
            { event_type: "output.transcript.start", source: "model", transcript_id: "one" },
            { event_type: "output.transcript.delta", text: line, transcript_id: "one" },
          ],
        });

        send({ event_type: "interaction.status_update", status: "idle" });
      };

      const start = () =>
        send(gpt ? { type: "session.started" } : { event_type: "interaction.connected" });

      const listen = (events: RTCDataChannel) => {
        native.events = events;

        events.addEventListener("message", ({ data }: MessageEvent<string>) => {
          if (data.includes("opening line")) {
            speak();
          }
        });

        if (events.readyState === "open") {
          start();
        } else {
          events.addEventListener("open", start);
        }
      };

      if (gpt) {
        pc.addEventListener("datachannel", ({ channel }) => listen(channel));
      }

      await pc.setRemoteDescription({ sdp, type: "offer" });

      if (!gpt) {
        listen(pc.createDataChannel("events"));
      }

      await pc.setLocalDescription();

      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("The peer never gathered.")), timeoutMs);

        const check = () => {
          if (pc.iceGatheringState === "complete") {
            clearTimeout(timer);
            resolve();
          }
        };

        pc.addEventListener("icegatheringstatechange", check);
        check();
      });

      return native;
    },
    { gpt: gptLive, line: openingLine, sdp: offer, timeoutMs: ANSWER_TIMEOUT_MS },
  );
}

/** Whether the provider's side has heard sound from the app, and sent it some. */
function soundOf(native: JSHandle<NativePeer>) {
  return native.evaluate(async ({ pc }) => {
    const report = await pc.getStats();
    const stats = [...report.values()] as Record<string, unknown>[];

    const counts = (type: string, packets: string) =>
      stats.some(
        (value) => value.type === type && value.kind === "audio" && Number(value[packets]) > 0,
      );

    return {
      heard: counts("inbound-rtp", "packetsReceived"),
      sent: counts("outbound-rtp", "packetsSent"),
    };
  });
}

test("a real WebRTC call carries sound both ways and hears the character, and End lets go of it", async ({
  browser,
}) => {
  const { goal, renting, user } = await createLanguageLearner({ withSubscription: true });

  const call = foundRow(
    await db
      .insert(tables.languageConversations)
      .values({
        chapterId: renting.id,
        goalId: goal.id,
        kind: "practice",
        language: "pt",
        level: "A2",
        liveModel: "google/gemini-live-1",
        minutes: 1,
        scenario: RENTING_SCENARIO,
        targetLanguage: "en",
        titleSnapshot: RENTING_SCENARIO.title,
        userId: user.id,
      })
      .returning(),
  );

  const peerContext = await browser.newContext();
  const peer = await peerContext.newPage();
  // The peer's voice plays only in a page its user touched.
  await peer.setContent("<button>Start test peer</button>");
  await peer.getByRole("button", { name: "Start test peer" }).click();

  const page = await openAs(browser, user);
  await quietMicrophone(page);
  await page.goto(`/conversation/${call.id}`);

  const offering = page.waitForRequest("**/live-session/**");
  await page.getByRole("button", { name: "Call Linda" }).click();
  const offered = await offering;
  const sdp = getString(offered.postDataJSON(), "sdp");

  await expect.poll(() => readOffer({ page, sdp })).toBeDefined();

  const session = await readOffer({ page, sdp });

  const native = await answerOffer({
    gptLive: session?.gptLive ?? false,
    offer: sdp ?? "",
    openingLine: RENTING_SCENARIO.openingLine,
    peer,
  });

  const answered = await page.request.post(
    `${process.env.LIVE_CALL_TEST_PROVIDER_URL}/sessions/${session?.id}/control/answer`,
    { data: { sdp: await native.evaluate(({ pc }) => pc.localDescription?.sdp) } },
  );

  expect(answered.ok()).toBe(true);

  await expect(
    page.getByRole("log", { name: "Conversation" }).getByText(RENTING_SCENARIO.openingLine),
  ).toBeVisible();

  await expect.poll(() => soundOf(native)).toStrictEqual({ heard: true, sent: true });

  await page.getByRole("button", { exact: true, name: "End" }).click();

  // Only the app can end a call: one that kept its connection would go on being billed.
  await expect.poll(() => native.evaluate(({ events }) => events?.readyState)).toBe("closed");
  await expect(page.getByRole("heading", { name: "Call ended" })).toBeVisible();

  await Promise.all([peerContext.close(), page.context().close()]);
});
