import { createFileRoute, Link } from '@tanstack/react-router';
import {
  ArrowRight,
  BellRing,
  CalendarDays,
  Check,
  Clock3,
  Gift,
  MessageSquareOff,
  Plus,
  ShieldCheck,
  Sparkles,
  Star,
  Users,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect } from 'react';
import { LangToggle } from '@/components/ui/lang-toggle';
import { SeoMeta } from '@/components/ui/seo-meta';
import { useI18n } from '@/lib/i18n';
import { useScreenTheme } from '@/lib/use-screen-theme';

export const Route = createFileRoute('/')({
  validateSearch: (search: Record<string, unknown>): { ref?: string } => ({
    ...(typeof search.ref === 'string' ? { ref: search.ref } : {}),
  }),
  component: MarketingLanding,
});

const FEATURES = [
  {
    icon: CalendarDays,
    title: 'Una agenda que se entiende de un vistazo',
    body: 'Consulta el día o el mes, mueve citas y bloquea huecos sin perder el contexto de cada profesional.',
  },
  {
    icon: Users,
    title: 'Tu equipo, con sus propias reglas',
    body: 'Asigna servicios, horarios y citas a cada profesional. Cada trabajador ve únicamente lo que necesita.',
  },
  {
    icon: ShieldCheck,
    title: 'Protección frente a las ausencias',
    body: 'Define límites, registra ausencias y evita que una reserva fantasma vuelva a ocupar una silla.',
  },
  {
    icon: BellRing,
    title: 'Avisos sin pagar cada mensaje',
    body: 'Korttes utiliza notificaciones push para avisar de nuevas citas, cambios y cancelaciones.',
  },
  {
    icon: Gift,
    title: 'Fidelización a tu manera',
    body: 'Activa una tarjeta digital, elige las visitas necesarias y decide qué recompensa recibe el cliente.',
  },
  {
    icon: Star,
    title: 'Clientes que vuelven y dejan reseña',
    body: 'Detecta quién lleva tiempo sin venir, recupera citas y dirige a los clientes satisfechos a Google.',
  },
] as const;

const FAQS = [
  {
    q: '¿Mis clientes tienen que descargar una app?',
    a: 'No. Pueden reservar desde el enlace de tu peluquería con Google o correo. Si quieren recibir avisos, pueden instalar Korttes como PWA en su móvil.',
  },
  {
    q: '¿Puedo añadir varios trabajadores?',
    a: 'Sí. Puedes añadir profesionales, configurar sus horarios y asignar qué servicios realiza cada uno. También pueden acceder con su propia cuenta.',
  },
  {
    q: '¿Korttes cobra comisión por cada reserva?',
    a: 'No. La suscripción cuesta 16,99 € al mes y no añadimos comisiones por cita ni límites artificiales de reservas.',
  },
  {
    q: '¿Puedo cancelar cuando quiera?',
    a: 'Sí. No hay permanencia. Puedes gestionar o cancelar la suscripción desde tu panel.',
  },
  {
    q: '¿Sirve para barberías y centros de estética?',
    a: 'Sí. Korttes funciona para negocios que reservan servicios por tiempo y profesional: peluquerías, barberías y pequeños centros de estética.',
  },
] as const;

const fadeUp = {
  initial: { opacity: 0, y: 22 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: '-80px' },
};

function MarketingLanding() {
  const { t } = useI18n();
  const { ref } = Route.useSearch();
  useScreenTheme('light');

  useEffect(() => {
    if (ref) localStorage.setItem('korttes.ref', ref.toUpperCase());
  }, [ref]);

  return (
    <div className="min-h-svh overflow-hidden bg-paper text-ink">
      <SeoMeta
        title={t('Software de reservas para peluquerías y barberías | Korttes')}
        description={t(
          'Agenda, reservas online, clientes y equipo en una sola app. Sin comisiones ni permanencia por 16,99 € al mes.',
        )}
        path="/"
      />

      <header className="safe-top fixed inset-x-0 top-0 z-50 border-b border-hairline/80 bg-paper/90 backdrop-blur-xl">
        <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between px-5 sm:px-8">
          <Link to="/" className="font-display text-2xl font-bold tracking-[-0.04em]">
            korttes
          </Link>
          <nav
            className="hidden items-center gap-7 text-sm font-semibold md:flex"
            aria-label={t('Navegación principal')}
          >
            <a href="#producto" className="transition-opacity hover:opacity-55">
              {t('Producto')}
            </a>
            <a href="#como-funciona" className="transition-opacity hover:opacity-55">
              {t('Cómo funciona')}
            </a>
            <a href="#precio" className="transition-opacity hover:opacity-55">
              {t('Precio')}
            </a>
            <a href="#preguntas" className="transition-opacity hover:opacity-55">
              {t('Preguntas')}
            </a>
          </nav>
          <div className="flex items-center gap-2 sm:gap-3">
            <LangToggle className="hidden sm:inline-flex" />
            <Link
              to="/login"
              className="hidden h-10 items-center px-2 font-display text-sm font-bold sm:flex"
            >
              {t('Entrar')}
            </Link>
            <Link
              to="/register"
              className="flex h-10 items-center rounded-full bg-ink px-4 font-display text-sm font-bold text-surface transition-transform hover:-translate-y-0.5"
            >
              {t('Crear cuenta')}
            </Link>
          </div>
        </div>
      </header>

      <main>
        <section className="relative pt-[calc(env(safe-area-inset-top)+7rem)] pb-20 sm:pt-40 sm:pb-28">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-[38rem] bg-[radial-gradient(circle_at_76%_15%,rgba(204,255,0,0.26),transparent_34%)]" />
          <div className="relative mx-auto grid w-full max-w-7xl gap-14 px-5 sm:px-8 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:gap-16">
            <motion.div
              initial={{ opacity: 0, y: 28 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55 }}
            >
              <div className="inline-flex items-center gap-2 rounded-full border border-hairline bg-surface px-3 py-1.5 text-xs font-bold uppercase tracking-[0.13em]">
                <span className="size-2 rounded-full bg-lime ring-4 ring-lime/20" />
                {t('Reservas para peluquerías y barberías')}
              </div>
              <h1 className="mt-7 font-display text-[clamp(3.55rem,8vw,7rem)] font-bold uppercase leading-[0.84] tracking-[-0.065em]">
                {t('Más sillas')}
                <br />
                <span className="relative inline-block">
                  <span className="relative z-10">{t('ocupadas.')}</span>
                  <span className="absolute inset-x-0 bottom-[0.08em] h-[0.22em] -rotate-1 bg-lime" />
                </span>
                <br />
                {t('Menos llamadas.')}
              </h1>
              <p className="mt-7 max-w-xl text-lg leading-relaxed text-muted sm:text-xl">
                {t(
                  'Agenda, reservas, equipo y clientes en un solo lugar. Tus clientes reservan 24/7 y tú mantienes el control.',
                )}
              </p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <Link
                  to="/register"
                  className="group flex h-14 items-center justify-center gap-2 rounded-full bg-lime px-7 font-display font-bold text-on-lime transition-transform hover:-translate-y-0.5"
                >
                  {t('Empieza con Korttes')}
                  <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
                </Link>
                <a
                  href="#producto"
                  className="flex h-14 items-center justify-center rounded-full border border-ink/20 px-7 font-display font-bold transition-colors hover:bg-surface"
                >
                  {t('Ver cómo funciona')}
                </a>
              </div>
              <div className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted">
                {[t('Sin comisiones'), t('Sin permanencia'), t('Todo incluido')].map((item) => (
                  <span key={item} className="flex items-center gap-1.5">
                    <Check className="size-4 text-ink" strokeWidth={2.5} />
                    {item}
                  </span>
                ))}
              </div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 24 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.12 }}
              className="relative mx-auto w-full max-w-[590px]"
            >
              <AgendaPreview t={t} />
              <div className="absolute -right-3 -bottom-5 flex items-center gap-3 rounded-2xl border border-hairline bg-surface p-3 pr-5 shadow-xl sm:-right-8 sm:bottom-10">
                <div className="flex size-10 items-center justify-center rounded-full bg-lime">
                  <BellRing className="size-5" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-muted">{t('Nueva reserva')}</p>
                  <p className="font-display text-sm font-bold">{t('Hoy · 16:30 · Laura')}</p>
                </div>
              </div>
            </motion.div>
          </div>
        </section>

        <section className="border-y border-hairline bg-surface">
          <div className="mx-auto grid max-w-7xl grid-cols-2 divide-x divide-y divide-hairline px-5 sm:px-8 md:grid-cols-4 md:divide-y-0">
            {(
              [
                ['24/7', 'Reservas online'],
                ['0 €', 'Comisión por cita'],
                ['∞', 'Profesionales y servicios'],
                ['1', 'Precio claro'],
              ] as const
            ).map(([value, label]) => (
              <div key={label} className="flex min-h-32 flex-col justify-center px-5 py-6 sm:px-8">
                <strong className="font-display text-4xl font-bold tracking-tight">{value}</strong>
                <span className="mt-1 text-sm text-muted">{t(label)}</span>
              </div>
            ))}
          </div>
        </section>

        <section id="producto" className="scroll-mt-24 py-24 sm:py-32">
          <div className="mx-auto max-w-7xl px-5 sm:px-8">
            <motion.div {...fadeUp} transition={{ duration: 0.45 }} className="max-w-3xl">
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-muted">
                {t('Todo el negocio, conectado')}
              </p>
              <h2 className="mt-4 font-display text-4xl font-bold uppercase leading-[0.92] tracking-[-0.045em] sm:text-6xl">
                {t('Deja de gestionar citas en cinco sitios distintos.')}
              </h2>
              <p className="mt-5 max-w-2xl text-lg leading-relaxed text-muted">
                {t(
                  'Korttes reúne la agenda, el equipo y la relación con tus clientes para que cada reserva termine exactamente donde debe.',
                )}
              </p>
            </motion.div>

            <div className="mt-14 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map(({ icon: Icon, title, body }, index) => (
                <motion.article
                  key={title}
                  {...fadeUp}
                  transition={{ duration: 0.42, delay: index * 0.04 }}
                  className="group min-h-72 rounded-[1.5rem] border border-hairline bg-surface p-6 transition-transform hover:-translate-y-1"
                >
                  <div className="flex size-12 items-center justify-center rounded-2xl bg-paper-soft transition-colors group-hover:bg-lime">
                    <Icon className="size-5" />
                  </div>
                  <h3 className="mt-10 max-w-sm font-display text-2xl font-bold leading-tight tracking-tight">
                    {t(title)}
                  </h3>
                  <p className="mt-3 max-w-sm text-[15px] leading-relaxed text-muted">{t(body)}</p>
                </motion.article>
              ))}
            </div>
          </div>
        </section>

        <section className="bg-ink py-24 text-surface sm:py-32">
          <div className="mx-auto grid max-w-7xl gap-14 px-5 sm:px-8 lg:grid-cols-2 lg:items-center lg:gap-24">
            <motion.div {...fadeUp} transition={{ duration: 0.45 }}>
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-lime">
                {t('Menos huecos perdidos')}
              </p>
              <h2 className="mt-4 font-display text-4xl font-bold uppercase leading-[0.92] tracking-[-0.045em] sm:text-6xl">
                {t('Una ausencia no debería costarte todo el día.')}
              </h2>
              <p className="mt-6 max-w-xl text-lg leading-relaxed text-surface/65">
                {t(
                  'Configura tus normas de reserva, controla las ausencias y permite que una lista de espera recupere los huecos que vuelven a quedar libres.',
                )}
              </p>
              <ul className="mt-8 flex flex-col gap-4">
                {[
                  'Límite configurable de citas y ausencias',
                  'Cancelación y cambio de cita desde el móvil',
                  'Lista de espera para huecos liberados',
                  'Bloqueos manuales para descansos e imprevistos',
                ].map((item) => (
                  <li key={item} className="flex items-center gap-3 text-[15px] text-surface/90">
                    <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-lime text-ink">
                      <Check className="size-3.5" strokeWidth={3} />
                    </span>
                    {t(item)}
                  </li>
                ))}
              </ul>
            </motion.div>

            <motion.div {...fadeUp} transition={{ duration: 0.5 }} className="relative">
              <div className="rounded-[2rem] border border-white/10 bg-ink-soft p-5 sm:p-8">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-surface/55">{t('Hueco liberado')}</p>
                    <p className="mt-1 font-display text-3xl font-bold">17:00</p>
                  </div>
                  <span className="rounded-full bg-coral/15 px-3 py-1.5 text-xs font-bold text-coral">
                    {t('Cancelación')}
                  </span>
                </div>
                <div className="my-7 h-px bg-white/10" />
                <div className="rounded-2xl bg-surface p-4 text-ink">
                  <div className="flex items-start gap-3">
                    <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-lime">
                      <Sparkles className="size-5" />
                    </div>
                    <div>
                      <p className="font-display font-bold">{t('Avisamos a tu lista de espera')}</p>
                      <p className="mt-1 text-sm leading-relaxed text-muted">
                        {t(
                          'Tus clientes pueden ocupar el hueco sin que tengas que llamar a nadie.',
                        )}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
              <MessageSquareOff
                className="absolute -top-7 -right-2 size-16 rotate-6 text-lime sm:-right-8 sm:size-20"
                strokeWidth={1.4}
              />
            </motion.div>
          </div>
        </section>

        <section id="como-funciona" className="scroll-mt-24 py-24 sm:py-32">
          <div className="mx-auto max-w-7xl px-5 sm:px-8">
            <motion.div {...fadeUp} transition={{ duration: 0.45 }} className="max-w-2xl">
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-muted">
                {t('Listo en tres pasos')}
              </p>
              <h2 className="mt-4 font-display text-4xl font-bold uppercase leading-[0.92] tracking-[-0.045em] sm:text-6xl">
                {t('Tu agenda online antes del próximo corte.')}
              </h2>
            </motion.div>
            <div className="mt-14 grid border-y border-hairline md:grid-cols-3 md:divide-x md:divide-hairline">
              {(
                [
                  [
                    '01',
                    'Configura tu espacio',
                    'Añade horarios, servicios, precios y profesionales.',
                  ],
                  [
                    '02',
                    'Comparte tu enlace',
                    'Ponlo en Instagram, Google, WhatsApp o en el QR de tu local.',
                  ],
                  [
                    '03',
                    'Recibe reservas',
                    'Cada cita entra en la agenda del profesional correcto y avisa a las personas implicadas.',
                  ],
                ] as const
              ).map(([number, title, body]) => (
                <motion.article
                  key={number}
                  {...fadeUp}
                  transition={{ duration: 0.42 }}
                  className="border-b border-hairline py-8 last:border-b-0 md:border-b-0 md:px-8 md:first:pl-0 md:last:pr-0"
                >
                  <span className="font-display text-sm font-bold text-muted">{number}</span>
                  <h3 className="mt-12 font-display text-2xl font-bold tracking-tight">
                    {t(title)}
                  </h3>
                  <p className="mt-3 text-[15px] leading-relaxed text-muted">{t(body)}</p>
                </motion.article>
              ))}
            </div>
          </div>
        </section>

        <section id="precio" className="scroll-mt-24 bg-lime py-24 sm:py-28">
          <div className="mx-auto grid max-w-7xl gap-12 px-5 sm:px-8 lg:grid-cols-[1fr_0.8fr] lg:items-end">
            <motion.div {...fadeUp} transition={{ duration: 0.45 }}>
              <p className="text-xs font-bold uppercase tracking-[0.16em]">{t('Un único plan')}</p>
              <h2 className="mt-4 max-w-3xl font-display text-5xl font-bold uppercase leading-[0.88] tracking-[-0.055em] sm:text-7xl">
                {t('Todo Korttes. Sin letra pequeña.')}
              </h2>
              <p className="mt-6 max-w-xl text-lg leading-relaxed text-ink/70">
                {t(
                  'Reservas, equipo, clientes, estadísticas y fidelización incluidos desde el primer día.',
                )}
              </p>
            </motion.div>
            <motion.div
              {...fadeUp}
              transition={{ duration: 0.5, delay: 0.08 }}
              className="rounded-[2rem] bg-ink p-6 text-surface shadow-2xl sm:p-8"
            >
              <p className="text-sm font-semibold text-surface/55">{t('Tarifa plana mensual')}</p>
              <div className="mt-3 flex items-end gap-2">
                <strong className="font-display text-6xl font-bold tracking-[-0.06em] sm:text-7xl">
                  16,99 €
                </strong>
                <span className="pb-2 text-sm text-surface/55">/{t('mes')}</span>
              </div>
              <ul className="mt-8 flex flex-col gap-3 text-sm text-surface/85">
                {[
                  'Reservas y clientes ilimitados',
                  'Profesionales y servicios ilimitados',
                  'Todas las funciones incluidas',
                  'Sin comisiones y sin permanencia',
                ].map((item) => (
                  <li key={item} className="flex items-center gap-2.5">
                    <Check className="size-4 text-lime" strokeWidth={3} />
                    {t(item)}
                  </li>
                ))}
              </ul>
              <Link
                to="/register"
                className="mt-8 flex h-14 items-center justify-center rounded-full bg-lime px-6 font-display font-bold text-ink transition-transform hover:-translate-y-0.5"
              >
                {t('Crear mi cuenta')}
              </Link>
            </motion.div>
          </div>
        </section>

        <section id="preguntas" className="scroll-mt-24 py-24 sm:py-32">
          <div className="mx-auto grid max-w-7xl gap-12 px-5 sm:px-8 lg:grid-cols-[0.65fr_1fr] lg:gap-24">
            <motion.div {...fadeUp} transition={{ duration: 0.45 }}>
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-muted">FAQ</p>
              <h2 className="mt-4 font-display text-4xl font-bold uppercase leading-[0.92] tracking-[-0.045em] sm:text-6xl">
                {t('Lo que querrás saber antes de empezar.')}
              </h2>
            </motion.div>
            <div className="border-t border-hairline">
              {FAQS.map(({ q, a }) => (
                <details key={q} className="group border-b border-hairline">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-5 py-6 font-display text-lg font-bold tracking-tight marker:hidden sm:text-xl">
                    {t(q)}
                    <Plus className="size-5 shrink-0 transition-transform group-open:rotate-45" />
                  </summary>
                  <p className="max-w-2xl pb-6 text-[15px] leading-relaxed text-muted">{t(a)}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="px-5 pb-5 sm:px-8 sm:pb-8">
          <div className="mx-auto flex max-w-7xl flex-col items-start rounded-[2rem] bg-ink p-7 text-surface sm:p-12 lg:flex-row lg:items-end lg:justify-between lg:gap-12">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-lime">
                {t('Tu próxima reserva puede entrar sola')}
              </p>
              <h2 className="mt-4 max-w-4xl font-display text-4xl font-bold uppercase leading-[0.9] tracking-[-0.05em] sm:text-6xl">
                {t('Abre tu agenda mientras tú sigues trabajando.')}
              </h2>
            </div>
            <Link
              to="/register"
              className="mt-8 flex h-14 shrink-0 items-center gap-2 rounded-full bg-lime px-7 font-display font-bold text-ink transition-transform hover:-translate-y-0.5 lg:mt-0"
            >
              {t('Empieza con Korttes')}
              <ArrowRight className="size-4" />
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-hairline bg-surface">
        <div className="mx-auto grid max-w-7xl gap-10 px-5 py-12 sm:px-8 md:grid-cols-[1fr_auto_auto]">
          <div>
            <p className="font-display text-2xl font-bold tracking-[-0.04em]">korttes</p>
            <p className="mt-2 max-w-xs text-sm leading-relaxed text-muted">
              {t('Reservas online para peluquerías, barberías y centros de estética.')}
            </p>
            <LangToggle className="mt-4 sm:hidden" />
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-muted">
              {t('Acceso')}
            </p>
            <nav className="mt-4 flex flex-col gap-3 text-sm font-medium">
              <Link to="/acceso" className="hover:underline">
                {t('Elegir perfil')}
              </Link>
              <Link to="/login" className="hover:underline">
                {t('Entrar')}
              </Link>
              <Link to="/register" className="hover:underline">
                {t('Crear cuenta')}
              </Link>
              <Link to="/cliente" className="hover:underline">
                {t('Reservar como cliente')}
              </Link>
            </nav>
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-muted">{t('Legal')}</p>
            <nav className="mt-4 flex flex-col gap-3 text-sm font-medium">
              <Link to="/legal/$doc" params={{ doc: 'privacidad' }} className="hover:underline">
                {t('Política de privacidad')}
              </Link>
              <Link to="/legal/$doc" params={{ doc: 'terminos' }} className="hover:underline">
                {t('Términos y condiciones')}
              </Link>
              <Link to="/legal/$doc" params={{ doc: 'cookies' }} className="hover:underline">
                {t('Política de cookies')}
              </Link>
              <Link to="/legal/$doc" params={{ doc: 'aviso-legal' }} className="hover:underline">
                {t('Aviso legal')}
              </Link>
            </nav>
          </div>
        </div>
        <div className="border-t border-hairline">
          <div className="mx-auto flex max-w-7xl flex-col gap-2 px-5 py-5 text-xs text-muted sm:flex-row sm:items-center sm:justify-between sm:px-8">
            <span>© {new Date().getFullYear()} Korttes</span>
            <span>{t('Hecho para que tu agenda trabaje contigo.')}</span>
          </div>
        </div>
      </footer>
    </div>
  );
}

function AgendaPreview({ t }: { t: (key: string) => string }) {
  const hours = ['09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00'];
  return (
    <div className="relative overflow-hidden rounded-[2rem] border border-white/10 bg-ink p-4 text-surface shadow-[0_30px_80px_-30px_rgba(17,17,16,0.55)] sm:p-5">
      <div className="flex items-center justify-between border-b border-white/10 pb-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-surface/45">
            {t('Agenda')}
          </p>
          <p className="mt-1 font-display text-xl font-bold">{t('Viernes, 22 de agosto')}</p>
        </div>
        <div className="flex items-center gap-2 rounded-full bg-white/5 px-3 py-1.5 text-xs text-surface/60">
          <Clock3 className="size-3.5 text-lime" />
          {t('En directo')}
        </div>
      </div>
      <div className="grid grid-cols-[42px_1fr_1fr] border-b border-white/10 py-3 text-center text-xs font-bold">
        <span />
        <span>Laura</span>
        <span>Marc</span>
      </div>
      <div className="relative h-96">
        {hours.map((hour, index) => (
          <div
            key={hour}
            className="absolute inset-x-0 flex items-start"
            style={{ top: index * 48 }}
          >
            <span className="w-[42px] -translate-y-1/2 text-[10px] text-surface/35">{hour}</span>
            <span className="h-px flex-1 bg-white/[0.07]" />
          </div>
        ))}
        <div className="absolute top-0 bottom-0 left-[calc(42px+50%)] w-px bg-white/[0.07]" />
        <Appointment
          top={22}
          left="44px"
          right="calc(50% + 5px)"
          height={70}
          title={t('Corte + barba')}
          meta="09:30 · 60 min"
        />
        <Appointment
          top={104}
          left="calc(50% + 5px)"
          right="0"
          height={46}
          title={t('Corte')}
          meta="11:10 · 45 min"
          muted
        />
        <Appointment
          top={176}
          left="44px"
          right="calc(50% + 5px)"
          height={58}
          title={t('Color')}
          meta="12:40 · 90 min"
          muted
        />
        <Appointment
          top={276}
          left="calc(50% + 5px)"
          right="0"
          height={64}
          title={t('Corte + barba')}
          meta="14:45 · 60 min"
        />
        <div className="absolute inset-x-[42px] top-[250px] z-20 flex items-center">
          <span className="size-2 rounded-full bg-coral" />
          <span className="h-px flex-1 bg-coral" />
        </div>
      </div>
    </div>
  );
}

function Appointment({
  top,
  left,
  right,
  height,
  title,
  meta,
  muted = false,
}: {
  top: number;
  left: string;
  right: string;
  height: number;
  title: string;
  meta: string;
  muted?: boolean;
}) {
  return (
    <div
      className={`absolute z-10 overflow-hidden rounded-xl border-l-2 p-2.5 ${
        muted ? 'border-surface/35 bg-white/[0.08]' : 'border-lime bg-lime/15'
      }`}
      style={{ top, left, right, height }}
    >
      <p className="truncate font-display text-xs font-bold">{title}</p>
      <p className="mt-0.5 truncate text-[10px] text-surface/50">{meta}</p>
    </div>
  );
}
