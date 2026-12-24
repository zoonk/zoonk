"use client";

import { useAwake } from "@/camera/use-awake";
import { type FollowedBoard as Followed } from "@zoonk/core/schools/room/follow-board";
import { Button } from "@zoonk/ui/components/button";
import { safeAsync } from "@zoonk/utils/error";
import { httpStatus } from "@zoonk/utils/http-status";
import { MaximizeIcon, WifiOffIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect, useState } from "react";
import { BoardCode } from "./board-code";
import { RoomBoardView } from "./room-board";

const ASK_EVERY_MS = 1000;
/** A request the network lost is asked again instead of waited for. */
const GIVE_UP_MS = 8000;
/** One missed answer happens. After a few, whoever is at the board should know it stopped. */
const MISSES_TO_SAY = 4;

type State =
  | { followed: Followed; status: "following" }
  | { status: "opening" }
  | { status: "wrong" };

const wait = (ms: number) =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

type Asked = Exclude<State, { status: "opening" }>;

/** Null while nothing changed. */
async function askBoard(code: string, turn: number | null): Promise<Asked | null> {
  const query = turn === null ? "" : `?turn=${turn}`;

  const response = await fetch(`/api/board/${encodeURIComponent(code)}${query}`, {
    cache: "no-store",
    signal: AbortSignal.timeout(GIVE_UP_MS),
  });

  if (response.status === httpStatus.notFound) {
    return { status: "wrong" };
  }

  if (!response.ok) {
    throw new Error(`The board answered ${response.status}`);
  }

  return response.status === httpStatus.noContent
    ? null
    : // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The app's own route answers with this shape.
      { followed: (await response.json()) as Followed, status: "following" };
}

function tryBoard(code: string, turn: number | null) {
  return safeAsync(() => askBoard(code, turn));
}

/** Asks once a second, after the last answer came, so a slow line never has two on it. */
function useBoard(code: string): { isCutOff: boolean; state: State } {
  const [state, setState] = useState<State>({ status: "opening" });
  const [misses, setMisses] = useState(0);

  useEffect(() => {
    const leaving = new AbortController();
    const { signal } = leaving;

    const follow = async () => {
      let turn: number | null = null;

      while (!signal.aborted) {
        const start = performance.now();
        // oxlint-disable-next-line no-await-in-loop -- One question at a time.
        const { data, error }: Awaited<ReturnType<typeof tryBoard>> = await tryBoard(code, turn);

        if (signal.aborted) {
          return;
        }

        setMisses((before) => (error ? before + 1 : 0));

        if (data) {
          setState(data);

          if (data.status === "wrong") {
            return;
          }

          turn = data.followed.board?.turn ?? 0;
        }

        // oxlint-disable-next-line no-await-in-loop -- The rest of the second.
        await wait(Math.max(0, ASK_EVERY_MS - (performance.now() - start)));
      }
    };

    void follow();
    return () => leaving.abort();
  }, [code]);

  return { isCutOff: misses >= MISSES_TO_SAY, state };
}

function WaitingBoard({ className }: { className: string }) {
  const t = useExtracted();

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 px-6 text-center">
      <h1 className="text-[max(2.5rem,7cqw)] leading-none font-semibold tracking-tight">
        {className}
      </h1>
      <p className="text-muted-foreground text-[max(1.125rem,2.2cqw)]" role="status">
        {t("The first question shows up here.")}
      </p>
    </main>
  );
}

/** The class's board on a computer nobody signed in on. It says what the teacher shows and changes nothing. */
export function FollowedBoard({ code }: { code: string }) {
  const t = useExtracted();
  const { isCutOff, state } = useBoard(code);
  useAwake(state.status === "following");

  if (state.status === "wrong") {
    return <BoardCode isWrong />;
  }

  if (state.status === "opening") {
    return <main aria-busy="true" className="min-h-dvh" />;
  }

  const { board, className } = state.followed;

  return (
    <div className="group @container relative">
      {board ? <RoomBoardView board={board} /> : <WaitingBoard className={className} />}
      {isCutOff && (
        <p
          className="bg-foreground text-background absolute inset-e-6 bottom-6 flex items-center gap-2 rounded-full px-5 py-3 text-lg font-medium"
          role="status"
        >
          <WifiOffIcon aria-hidden="true" className="size-5" />
          {t("No internet")}
        </p>
      )}
      <Button
        aria-label={t("Full screen")}
        className="absolute inset-e-4 top-4 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 in-[:fullscreen]:hidden"
        onClick={() => void document.documentElement.requestFullscreen()}
        size="icon-lg"
        variant="secondary"
      >
        <MaximizeIcon aria-hidden="true" />
      </Button>
    </div>
  );
}
