"use client";

import { useExtracted } from "next-intl";
import { useHours } from "./booking-hours";
import {
  ACCENT,
  CARD,
  Chevron,
  EDGE,
  GREEN,
  INK,
  LINE,
  ONE_LINE,
  PHONE,
  ROWS_TOP,
  ROW_HEIGHT,
  Row,
  SWITCH,
  Switch,
  TINT,
  drawBookingScreen,
} from "./booking-kit";
import { type ProductPictureFile, ringOn } from "./product-drawing";

function Status({ children, moved = false }: { children: string; moved?: boolean }) {
  return (
    <div
      style={{
        ...ONE_LINE,
        background: moved ? TINT : "#dff5e8",
        borderRadius: 14,
        color: moved ? ACCENT : GREEN,
        flexShrink: 0,
        fontSize: 16,
        fontWeight: 600,
        lineHeight: "28px",
        maxWidth: 170,
        padding: "0 12px",
      }}
    >
      {children}
    </div>
  );
}

function Hour({ children }: { children: string }) {
  return (
    <div style={{ fontSize: 18, fontVariantNumeric: "tabular-nums", fontWeight: 600, width: 54 }}>
      {children}
    </div>
  );
}

const CLIENTS = [
  { hour: "9:00", name: "Ana Souza" },
  { hour: "10:30", name: "Hugo Blanc" },
  { hour: "13:00", name: "Mei Tanaka" },
  { hour: "15:00", name: "Omar Haddad" },
  { hour: "16:30", name: "Lena Fischer" },
];

const MOVED = "Mei Tanaka";

/** The day as the app shows it once everyone answered. */
function useDay(): ProductPictureFile {
  const t = useExtracted("brandDemo");

  return drawBookingScreen(
    t({
      description: "The title of a made-up booking app's day: the people coming tomorrow.",
      message: "Tomorrow",
    }),
    CLIENTS.map(({ hour, name }, index) => (
      <div
        key={hour}
        style={{
          alignItems: "center",
          borderBottom: `1px solid ${LINE}`,
          boxSizing: "border-box",
          display: "flex",
          gap: 10,
          height: ROW_HEIGHT - 12,
          left: EDGE,
          position: "absolute",
          right: EDGE,
          top: ROWS_TOP + index * (ROW_HEIGHT - 12),
        }}
      >
        <Hour>{hour}</Hour>
        <div style={{ ...ONE_LINE, flex: 1, fontSize: 19, minWidth: 0 }}>{name}</div>
        <Status moved={name === MOVED}>
          {name === MOVED
            ? t({
                description: "In a made-up booking app: a client moved their visit to another day.",
                message: "Moved",
              })
            : t({
                description:
                  "In a made-up booking app: a client answered that they are coming tomorrow.",
                message: "Coming",
              })}
        </Status>
      </div>
    )),
  );
}

function useSettings(): ProductPictureFile {
  const t = useExtracted("brandDemo");

  const names = [
    t({ description: "A row in a made-up booking app's settings.", message: "Opening hours" }),
    t({
      description: "A row in a made-up booking app's settings: what it does and what each costs.",
      message: "Services and prices",
    }),
    t({ description: "A booking app's product.", message: "Reminders" }),
    t({
      description: "A booking app's product: part of the price paid in advance.",
      message: "Deposits",
    }),
    t({ description: "A row in a made-up booking app's settings.", message: "Your team" }),
  ];

  return drawBookingScreen(
    t("Settings"),
    names.map((name, index) => <Row end={<Chevron />} index={index} key={name} title={name} />),
  );
}

const MESSAGE_TOP = ROWS_TOP + 2 * ROW_HEIGHT + EDGE;

function useReminders(on: boolean): ProductPictureFile {
  const t = useExtracted("brandDemo");

  return drawBookingScreen(
    t({ description: "A booking app's product.", message: "Reminders" }),
    <>
      <Row
        end={<Switch on={on} />}
        index={0}
        line={t({
          description: "Under a reminder in a made-up booking app: how and when it goes out.",
          message: "By text, at 10:00",
        })}
        title={t({
          description: "A reminder a made-up booking app sends its clients, one day before.",
          message: "The day before",
        })}
      />
      <Row
        end={<Switch on={false} />}
        index={1}
        line={t({
          description: "Under a reminder in a made-up booking app: how it goes out.",
          message: "By text",
        })}
        title={t({
          description: "A reminder a made-up booking app sends its clients, two hours before.",
          message: "Two hours before",
        })}
      />
      <div
        style={{
          background: on ? ACCENT : TINT,
          borderRadius: "22px 22px 22px 6px",
          boxSizing: "border-box",
          color: on ? "#fff" : INK,
          fontSize: 19,
          left: EDGE,
          lineHeight: "27px",
          padding: "16px 20px",
          position: "absolute",
          top: MESSAGE_TOP,
          width: 300,
        }}
      >
        {t({
          description:
            "The text message a made-up booking app sends a client the day before. Keep the name.",
          message: "Hi Ana! See you tomorrow at 9:00. Can you still make it?",
        })}
      </div>
    </>,
  );
}

const DEPOSIT = "$10";
const FADED = 0.45;

function useDeposits(on: boolean): ProductPictureFile {
  const t = useExtracted("brandDemo");

  return drawBookingScreen(
    t({
      description: "A booking app's product: part of the price paid in advance.",
      message: "Deposits",
    }),
    <>
      <Row
        end={<Switch on={on} />}
        index={0}
        line={t({
          description: "Under a switch in a made-up booking app that asks clients for a deposit.",
          message: "When someone books",
        })}
        title={t({
          description:
            "A switch in a made-up booking app: clients pay part of the price when they book.",
          message: "Ask for a deposit",
        })}
      />
      <div
        style={{
          ...CARD,
          alignItems: "center",
          display: "flex",
          fontSize: 44,
          fontVariantNumeric: "tabular-nums",
          fontWeight: 700,
          height: 112,
          justifyContent: "space-between",
          left: EDGE,
          opacity: on ? 1 : FADED,
          padding: "0 24px",
          position: "absolute",
          right: EDGE,
          top: ROWS_TOP + ROW_HEIGHT + 24,
        }}
      >
        <Step sign="−" />
        <span>{DEPOSIT}</span>
        <Step sign="+" />
      </div>
    </>,
  );
}

function Step({ sign }: { sign: string }) {
  return (
    <span
      style={{
        background: TINT,
        borderRadius: 26,
        color: ACCENT,
        fontSize: 32,
        fontWeight: 500,
        height: 52,
        lineHeight: "48px",
        textAlign: "center",
        width: 52,
      }}
    >
      {sign}
    </span>
  );
}

const RING_ROOM = 6;

const FIRST_SWITCH = {
  ...SWITCH,
  x: PHONE.width - EDGE - SWITCH.width,
  y: ROWS_TOP + (ROW_HEIGHT - 1 - SWITCH.height) / 2,
};

const REMINDERS_ROW = {
  height: ROW_HEIGHT - 2 * EDGE,
  width: PHONE.width - 2 * EDGE,
  x: EDGE,
  y: ROWS_TOP + 2 * ROW_HEIGHT + EDGE,
};

/** The booking app's own screens, one picture each. */
export function useBookingScreens() {
  return {
    day: useDay(),
    depositOff: useDeposits(false),
    depositOn: useDeposits(true),
    hours: useHours(),
    remindersOff: useReminders(false),
    remindersOn: useReminders(true),
    settings: useSettings(),
  };
}

export const BOOKING_RINGS = {
  firstSwitch: ringOn({ box: FIRST_SWITCH, picture: PHONE, room: RING_ROOM }),
  remindersRow: ringOn({ box: REMINDERS_ROW, picture: PHONE, room: RING_ROOM }),
};
