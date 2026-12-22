import type { CSSProperties } from "react";
import { BellIcon } from "@/components/icons";

// Animated illustration of a week being booked (see the .scene-* classes in
// globals.css). Pure markup and CSS: no JavaScript, and it stops for people
// who prefer reduced motion. Decorative: hidden from screen readers.

const DAYS = ["Lun", "Mar", "Mié", "Jue", "Vie"];
const HOURS = ["9:00", "10:00", "11:00", "12:00", "13:00"];

type Block = {
  day: number;
  hour: number;
  span: number;
  title: string;
  who: string;
  tone: string;
};

const BLOCKS: Block[] = [
  {
    day: 0,
    hour: 0,
    span: 1,
    title: "Peluquería",
    who: "Marta",
    tone: "bg-mint-100 text-mint-700 border-mint-500",
  },
  {
    day: 1,
    hour: 2,
    span: 1,
    title: "Revisión",
    who: "Pablo",
    tone: "bg-grape-100 text-grape-700 border-grape-500",
  },
  {
    day: 3,
    hour: 0,
    span: 1,
    title: "Primera visita",
    who: "Lucía",
    tone: "bg-sun-100 text-sun-700 border-sun-400",
  },
  {
    day: 4,
    hour: 2,
    span: 2,
    title: "Taller grupal",
    who: "6 plazas",
    tone: "bg-rose-100 text-rose-700 border-rose-500",
  },
  {
    day: 0,
    hour: 3,
    span: 1,
    title: "Consulta",
    who: "Andrés",
    tone: "bg-peach-100 text-peach-800 border-peach-400",
  },
];

// The slot the cursor books: Wednesday 10:00.
const TARGET = { day: 2, hour: 1 };

const cell = (day: number, hour: number, span = 1): CSSProperties => ({
  gridColumn: day + 2,
  gridRow: `${hour + 2} / span ${span}`,
});

function MeetingCard({ className = "" }: { className?: string }) {
  return (
    <div
      className={`w-52 rounded-2xl border border-line bg-surface p-3 shadow-[0_12px_30px_-12px_rgb(23_34_79/0.35)] ${className}`}
    >
      <div className="mb-2 flex items-center justify-between text-xs font-semibold">
        <span className="flex items-center gap-1.5">
          <span className="scene-pulse size-2 rounded-full bg-mint-500" />
          Videollamada
        </span>
        <span className="text-ink-soft">12:04</span>
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        <div className="relative grid aspect-[4/3] place-items-center rounded-lg bg-grape-100">
          <span className="grid size-8 place-items-center rounded-full bg-grape-500 text-xs font-bold text-white">
            PA
          </span>
          <span className="absolute bottom-1 left-1 flex h-3 items-end gap-0.5">
            {[0, 1, 2].map((i) => (
              <span
                key={i}
                className="scene-bar w-0.5 rounded bg-grape-700"
                style={{ height: "100%", animationDelay: `${i * 0.25}s` }}
              />
            ))}
          </span>
        </div>
        <div className="grid aspect-[4/3] place-items-center rounded-lg bg-sun-100">
          <span className="grid size-8 place-items-center rounded-full bg-sun-400 text-xs font-bold text-brand-900">
            TÚ
          </span>
        </div>
      </div>
    </div>
  );
}

export function BookingScene({ compact = false }: { compact?: boolean }) {
  return (
    <div
      aria-hidden="true"
      className="relative mx-auto w-full max-w-xl select-none"
    >
      {/* Soft color shapes behind the card */}
      <div className="absolute -top-8 -left-6 size-40 rounded-full bg-peach-200 blur-2xl dark:bg-peach-400/30" />
      <div className="absolute -right-4 -bottom-10 size-48 rounded-full bg-brand-200 blur-2xl dark:bg-brand-500/30" />
      <div className="absolute top-1/3 -right-10 size-28 rounded-full bg-mint-100 blur-xl" />

      <div className="relative rounded-3xl border border-line bg-surface p-4 text-ink shadow-[0_30px_60px_-25px_rgb(23_34_79/0.45)] sm:p-5">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold tracking-wide text-ink-soft uppercase">
              Enero 2027
            </p>
            <p className="font-display text-lg font-bold">Esta semana</p>
          </div>
          <p className="rounded-full bg-brand-50 px-3 py-1 text-sm font-semibold text-brand-700">
            <span className="scene-count tabular-nums" /> citas nuevas
          </p>
        </div>

        <div className="grid grid-cols-[2.6rem_repeat(5,1fr)] grid-rows-[auto_repeat(5,2.9rem)] gap-1 text-[0.7rem] sm:grid-rows-[auto_repeat(5,3.3rem)]">
          {DAYS.map((day, i) => (
            <span
              key={day}
              className="pb-1 text-center font-semibold text-ink-soft"
              style={{ gridColumn: i + 2, gridRow: 1 }}
            >
              {day}
            </span>
          ))}
          {HOURS.map((hour, i) => (
            <span
              key={hour}
              className="pt-0.5 pr-1 text-right text-ink-soft tabular-nums"
              style={{ gridColumn: 1, gridRow: i + 2 }}
            >
              {hour}
            </span>
          ))}
          {DAYS.flatMap((day, d) =>
            HOURS.map((hour, h) => (
              <span
                key={`${day}-${hour}`}
                className="rounded-lg bg-canvas"
                style={cell(d, h)}
              />
            )),
          )}
          {BLOCKS.map((block, i) => (
            <span
              key={`${block.day}-${block.hour}`}
              className={`animate-enter z-10 flex flex-col justify-center overflow-hidden rounded-lg border-l-4 px-1.5 leading-tight ${block.tone}`}
              style={{
                ...cell(block.day, block.hour, block.span),
                animationDelay: `${0.15 + i * 0.12}s`,
              }}
            >
              {/* Too narrow for words on phones: the colored block is enough. */}
              <span className="hidden truncate font-bold sm:block">
                {block.title}
              </span>
              <span className="hidden truncate opacity-80 sm:block">
                {block.who}
              </span>
            </span>
          ))}

          {/* The free slot lights up, the cursor clicks it, the booking pops in. */}
          <span
            className="scene-slot z-10 rounded-lg border-2 border-dashed border-brand-400 bg-brand-50"
            style={cell(TARGET.day, TARGET.hour)}
          />
          <span
            className="scene-booking z-20 flex flex-col justify-center overflow-hidden rounded-lg bg-primary px-1.5 leading-tight text-white shadow-lg"
            style={cell(TARGET.day, TARGET.hour)}
          >
            <span className="truncate font-bold">
              ✓<span className="hidden sm:inline"> Tu cita</span>
            </span>
            <span className="truncate opacity-85">10:00</span>
          </span>
          <span
            className="pointer-events-none relative z-30"
            style={cell(TARGET.day, TARGET.hour)}
          >
            <span className="scene-ripple absolute top-1/2 left-1/2 -mt-3 -ml-3 size-6 rounded-full bg-brand-400" />
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="scene-cursor absolute top-1/2 left-1/2 size-6 drop-shadow"
            >
              <path
                d="M4 2l16 9-7 2-3 7z"
                fill="#17224f"
                stroke="#fff"
                strokeWidth="1.5"
                strokeLinejoin="round"
              />
            </svg>
          </span>
        </div>
      </div>

      {/* Confirmation toast */}
      <div className="scene-toast absolute -bottom-6 left-4 z-30 flex items-center gap-3 rounded-2xl bg-brand-900 px-4 py-3 text-sm text-white shadow-xl sm:left-10">
        <span className="grid size-8 place-items-center rounded-full bg-mint-500 font-bold text-brand-900">
          ✓
        </span>
        <span>
          <span className="block font-semibold">Cita confirmada</span>
          <span className="block text-xs text-brand-200">
            Miércoles, 10:00 · correo enviado
          </span>
        </span>
      </div>

      {!compact ? (
        <>
          <MeetingCard className="animate-float absolute -right-10 -bottom-14 z-30 hidden lg:block" />
          <div className="animate-float-slow absolute -top-5 left-[40%] z-30 hidden items-center gap-2 rounded-2xl border border-line bg-surface px-3 py-2 text-xs font-semibold shadow-lg lg:flex">
            <span className="grid size-7 place-items-center rounded-full bg-sun-100 text-sun-700">
              <BellIcon className="size-4" />
            </span>
            Recordatorio enviado
          </div>
        </>
      ) : null}
    </div>
  );
}
