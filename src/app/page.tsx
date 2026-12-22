import Link from "next/link";
import { ProductLogo } from "@/components/brand/logo";
import {
  ArrowRightIcon,
  CalendarIcon,
  ClockIcon,
  LinkIcon,
  MailIcon,
  PaletteIcon,
  ShieldIcon,
  UsersIcon,
} from "@/components/icons";
import { BookingScene } from "@/components/landing/booking-scene";
import { LegalFooter } from "@/components/legal-footer";
import { ThemeToggle } from "@/components/theme-toggle";
import { product } from "@/config/product";

const features = [
  {
    icon: CalendarIcon,
    tone: "bg-brand-100 text-brand-700",
    title: "Tu página de reservas",
    text: "Una dirección propia con tus servicios y tus huecos libres. Tus clientes reservan sin llamarte ni crear una cuenta.",
  },
  {
    icon: ClockIcon,
    tone: "bg-mint-100 text-mint-700",
    title: "Tus horarios, también partidos",
    text: "Mañanas y tardes, márgenes entre citas y antelación mínima. Nunca se reserva lo que no puedes atender.",
  },
  {
    icon: UsersIcon,
    tone: "bg-grape-100 text-grape-700",
    title: "Fichas de clientes",
    text: "Cada reserva crea o actualiza la ficha del cliente, con su historial y tus notas en un solo sitio.",
  },
  {
    icon: MailIcon,
    tone: "bg-sun-100 text-sun-700",
    title: "Avisos por correo",
    text: "Confirmación al cliente con enlace para cancelar o añadir al calendario, y un aviso para ti en cada cita.",
  },
  {
    icon: PaletteIcon,
    tone: "bg-rose-100 text-rose-700",
    title: "Con tu marca",
    text: "Tu logo, tu color y tu mensaje de bienvenida. El texto se ajusta solo para que siempre se lea bien.",
  },
  {
    icon: ShieldIcon,
    tone: "bg-peach-100 text-peach-800",
    title: "Privacidad en serio",
    text: "Base de datos en Fráncfort, permiso comercial confirmado por correo y herramientas para atender los derechos de tus clientes.",
  },
];

const businesses = [
  ["Barbería", "bg-mint-100 text-mint-700"],
  ["Peluquería", "bg-rose-100 text-rose-700"],
  ["Estética", "bg-grape-100 text-grape-700"],
  ["Academias", "bg-sun-100 text-sun-700"],
  ["Asesorías", "bg-brand-100 text-brand-700"],
  ["Fotografía", "bg-peach-100 text-peach-800"],
  ["Talleres", "bg-mint-100 text-mint-700"],
  ["Veterinaria", "bg-grape-100 text-grape-700"],
  ["Idiomas", "bg-rose-100 text-rose-700"],
  ["Entrenamiento personal", "bg-sun-100 text-sun-700"],
] as const;

const steps = [
  {
    n: "1",
    tone: "bg-peach-400 text-brand-900",
    title: "Crea tu cuenta",
    text: "Con tu correo o con Google. Pones el nombre de tu negocio y listo.",
  },
  {
    n: "2",
    tone: "bg-mint-500 text-brand-900",
    title: "Define servicios y horario",
    text: "Cuánto dura cada cita, dónde es y cuándo atiendes.",
  },
  {
    n: "3",
    tone: "bg-sun-400 text-brand-900",
    title: "Comparte tu enlace",
    text: "En tu web, en Instagram o por WhatsApp. Las citas llegan solas.",
  },
];

const brandSamples = [
  {
    name: "Taller Turia",
    color: "#0F766E",
    text: "#FFFFFF",
    service: "Revisión · 45 min",
    rotate: "-rotate-3",
  },
  {
    name: "Estudio Lúa",
    color: "#C4314D",
    text: "#FFFFFF",
    service: "Corte y color · 90 min",
    rotate: "rotate-2 md:translate-y-6",
  },
  {
    name: "Academia Sol",
    color: "#F7C948",
    text: "#111827",
    service: "Clase de prueba · 60 min",
    rotate: "-rotate-1",
  },
];

export default function Home() {
  return (
    <>
      <header className="sticky top-0 z-40 border-b border-line/60 bg-canvas/85 backdrop-blur">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-4">
          <ProductLogo />
          <nav className="flex items-center gap-2">
            <ThemeToggle />
            <Link href="/entrar" className="btn btn-secondary btn-sm">
              Entrar
            </Link>
            <Link href="/registro" className="btn btn-primary btn-sm">
              Crear cuenta
            </Link>
          </nav>
        </div>
      </header>

      <main className="flex-1 overflow-x-clip">
        {/* Hero */}
        <section className="mx-auto grid w-full max-w-6xl items-center gap-16 px-6 pt-14 pb-24 md:pt-20 lg:grid-cols-[1fr_1.05fr]">
          <div>
            <p className="animate-enter mb-6 inline-flex items-center gap-2 rounded-full bg-surface px-3 py-1.5 text-sm font-semibold shadow-sm ring-1 ring-line">
              <span className="scene-pulse size-2 rounded-full bg-mint-500" />
              {product.name}, de {product.company}
            </p>
            <h1
              className="animate-enter text-5xl md:text-6xl"
              style={{ animationDelay: "0.08s" }}
            >
              Tus clientes reservan{" "}
              {/* nowrap keeps the comma with its word on narrow screens */}
              <span className="whitespace-nowrap">
                <span className="relative inline-block">
                  <span className="relative z-10 dark:text-peach-300">
                    solos
                  </span>
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-[-0.15em] bottom-[0.06em] -z-0 h-[0.38em] -rotate-1 rounded-md bg-peach-300 dark:bg-peach-400/25"
                  />
                </span>
                ,
              </span>{" "}
              a cualquier hora
            </h1>
            <p
              className="animate-enter mt-6 max-w-xl text-lg text-ink-soft"
              style={{ animationDelay: "0.16s" }}
            >
              Publica tus servicios y tu horario, comparte el enlace y deja de
              cuadrar citas por teléfono y WhatsApp.
            </p>
            <div
              className="animate-enter mt-8 flex flex-wrap gap-3"
              style={{ animationDelay: "0.24s" }}
            >
              <Link href="/registro" className="btn btn-primary group">
                Empezar gratis
                <ArrowRightIcon className="size-4 transition-transform group-hover:translate-x-0.5" />
              </Link>
              <Link href="/entrar" className="btn btn-secondary">
                Ya tengo cuenta
              </Link>
            </div>
            <ul
              className="animate-enter mt-8 flex flex-wrap gap-x-5 gap-y-2 text-sm text-ink-soft"
              style={{ animationDelay: "0.32s" }}
            >
              {[
                "Sin tarjeta",
                "Con tu logo y tu color",
                "Sin cookies al reservar",
              ].map((item) => (
                <li key={item} className="flex items-center gap-1.5">
                  <span className="grid size-4 place-items-center rounded-full bg-mint-100 text-[0.6rem] font-bold text-mint-700">
                    ✓
                  </span>
                  {item}
                </li>
              ))}
            </ul>
          </div>
          <div className="animate-enter" style={{ animationDelay: "0.2s" }}>
            <BookingScene />
          </div>
        </section>

        {/* Who it is for */}
        <section
          aria-label="Para qué negocios"
          className="border-y border-line bg-surface py-5"
        >
          <div className="flex w-max animate-marquee gap-3 hover:[animation-play-state:paused]">
            {[...businesses, ...businesses].map(([name, tone], i) => (
              <span
                key={`${name}-${i < businesses.length ? "a" : "b"}`}
                aria-hidden={i >= businesses.length ? true : undefined}
                className={`rounded-full px-4 py-1.5 text-sm font-semibold whitespace-nowrap ${tone}`}
              >
                {name}
              </span>
            ))}
          </div>
        </section>

        {/* Features */}
        <section
          aria-labelledby="features"
          className="mx-auto w-full max-w-6xl px-6 py-24"
        >
          <h2 id="features" className="max-w-2xl text-4xl md:text-5xl">
            Todo lo que necesita tu agenda, nada que te complique
          </h2>
          <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {features.map(({ icon: FeatureIcon, tone, title, text }) => (
              <article
                key={title}
                className="card group p-6 transition-transform duration-200 hover:-translate-y-1"
              >
                <span
                  className={`mb-5 grid size-12 place-items-center rounded-2xl transition-transform group-hover:rotate-6 ${tone}`}
                >
                  <FeatureIcon className="size-6" />
                </span>
                <h3 className="text-xl">{title}</h3>
                <p className="mt-2 text-ink-soft">{text}</p>
              </article>
            ))}
          </div>
        </section>

        {/* How it works */}
        <section
          aria-labelledby="steps"
          className="bg-brand-900 py-24 text-white"
        >
          <div className="mx-auto w-full max-w-6xl px-6">
            <h2 id="steps" className="text-4xl md:text-5xl">
              En marcha en <span className="text-peach-300">tres pasos</span>
            </h2>
            <ol className="mt-12 grid gap-6 md:grid-cols-3">
              {steps.map((step) => (
                <li
                  key={step.n}
                  className="rounded-3xl bg-white/5 p-6 ring-1 ring-white/10"
                >
                  <span
                    className={`mb-5 grid size-12 place-items-center rounded-2xl font-display text-2xl font-bold ${step.tone}`}
                  >
                    {step.n}
                  </span>
                  <h3 className="text-2xl">{step.title}</h3>
                  <p className="mt-2 text-brand-200">{step.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Branding */}
        <section
          aria-labelledby="branding"
          className="mx-auto grid w-full max-w-6xl items-center gap-14 px-6 py-24 lg:grid-cols-2"
        >
          <div>
            <span className="mb-4 grid size-12 place-items-center rounded-2xl bg-rose-100 text-rose-700">
              <LinkIcon className="size-6" />
            </span>
            <h2 id="branding" className="text-4xl md:text-5xl">
              Tu página, con tu cara
            </h2>
            <p className="mt-4 max-w-lg text-lg text-ink-soft">
              Cada negocio tiene su dirección, su logo y su color. Tus clientes
              ven tu marca, no la nuestra.
            </p>
          </div>
          <div
            aria-hidden="true"
            className="flex flex-col items-center gap-4 sm:flex-row sm:items-start sm:justify-center"
          >
            {brandSamples.map((sample, i) => (
              <div
                key={sample.name}
                className={`animate-float w-48 overflow-hidden rounded-2xl border border-line bg-surface shadow-xl ${sample.rotate}`}
                style={{ animationDelay: `${i * -2}s` }}
              >
                <div className="h-2" style={{ background: sample.color }} />
                <div className="space-y-3 p-4">
                  <div className="flex items-center gap-2">
                    <span
                      className="grid size-8 place-items-center rounded-lg text-sm font-bold"
                      style={{ background: sample.color, color: sample.text }}
                    >
                      {sample.name.charAt(0)}
                    </span>
                    <span className="font-display text-sm font-bold">
                      {sample.name}
                    </span>
                  </div>
                  <p className="text-xs text-ink-soft">{sample.service}</p>
                  <div className="grid grid-cols-3 gap-1.5">
                    {["10:00", "11:30", "17:00"].map((time, t) => (
                      <span
                        key={time}
                        className="rounded-md py-1 text-center text-[0.7rem] font-semibold"
                        style={
                          t === 1
                            ? { background: sample.color, color: sample.text }
                            : { background: `${sample.color}1f` }
                        }
                      >
                        {time}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* CTA */}
        <section className="mx-auto w-full max-w-6xl px-6 pb-24">
          <div className="relative overflow-hidden rounded-[2rem] bg-primary px-8 py-14 text-center text-white md:px-16">
            <div
              aria-hidden="true"
              className="absolute -top-16 -left-10 size-56 rounded-full bg-peach-400/40 blur-2xl"
            />
            <div
              aria-hidden="true"
              className="absolute -right-10 -bottom-20 size-64 rounded-full bg-mint-500/30 blur-2xl"
            />
            <h2 className="relative text-4xl md:text-5xl">
              Deja que la agenda se llene sola
            </h2>
            <p className="relative mx-auto mt-4 max-w-xl text-brand-200">
              Crea tu página de reservas hoy. Empieza gratis, sin tarjeta.
            </p>
            <Link
              href="/registro"
              className="btn relative mt-8 bg-peach-400 text-brand-900 hover:bg-peach-300"
            >
              Crear mi agenda
              <ArrowRightIcon className="size-4" />
            </Link>
          </div>
        </section>
      </main>

      <LegalFooter />
    </>
  );
}
