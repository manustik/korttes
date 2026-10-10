import {
  ArrowRight,
  BadgeCheck,
  BriefcaseBusiness,
  CalendarCheck2,
  Check,
  CircleUserRound,
  Link2,
  LockKeyhole,
  Store,
  UserRound,
} from 'lucide-react';
import { motion } from 'motion/react';

type Translate = (key: string) => string;

interface JourneyStep {
  plan?: 'pro';
  title: string;
  body: string;
  points: string[];
}

interface ProductScreen {
  src: string;
  alt: string;
  label: string;
}

interface RoleChapterProps {
  id: string;
  number: string;
  profileName: string;
  title: string;
  intro: string;
  permission: string;
  icon: typeof Store;
  tone: 'paper' | 'ink' | 'lime';
  steps: JourneyStep[];
  screens: ProductScreen[];
  t: Translate;
}

const BUSINESS_STEPS: JourneyStep[] = [
  {
    title: 'Crea y activa el negocio',
    body: 'Elige Gratis o Pro al registrarte con Google o correo y configura el negocio. Gratis abre el panel sin tarjeta; si eliges Pro, confirma después la suscripción en Stripe o continúa con Gratis.',
    points: [
      'Nombre, enlace público, dirección, teléfono y zona horaria.',
      'Primer horario, profesional y servicio durante el alta.',
      'Empieza Gratis: 1 profesional y 30 citas al mes, sin tarjeta. Pro por 16,99 €/mes, con equipo y herramientas avanzadas, sin comisión por cita.',
    ],
  },
  {
    title: 'Construye la página pública',
    body: 'La ficha del negocio es el escaparate desde el que reservan los clientes.',
    points: [
      'Logo, datos de contacto, Instagram y aviso opcional para clientes.',
      'Visibilidad controlada, enlace directo y código QR descargable.',
      'Enlace de Google para solicitar reseñas después de una visita.',
    ],
  },
  {
    title: 'Define cuándo y qué se puede reservar',
    body: 'La disponibilidad nace de reglas reales, no de una lista de horas fija.',
    points: [
      'Horario semanal, descansos y festivos o cierres concretos.',
      'Servicios con nombre, duración y precio.',
      'Asignación de uno, varios o todos los profesionales a cada servicio.',
    ],
  },
  {
    plan: 'pro',
    title: 'Organiza el equipo',
    body: 'El negocio puede trabajar con profesionales internos o con trabajadores que tengan su propia cuenta.',
    points: [
      'Alta por nombre, UID personal o enlace de invitación.',
      'Horario y disponibilidad individual por profesional.',
      'Reglas propias de antelación, cancelación y límite diario de citas.',
    ],
  },
  {
    title: 'Gestiona el día desde la agenda',
    body: 'La agenda muestra cada profesional en su columna y evita perder el contexto del negocio.',
    points: [
      'Vista diaria y mensual con navegación por fechas.',
      'Creación manual de citas y movimiento a otro hueco disponible.',
      'Bloqueo de descansos o imprevistos para una persona o todo el salón.',
      'Cancelar, llamar, marcar una ausencia o deshacerla desde la cita.',
    ],
  },
  {
    plan: 'pro',
    title: 'Conoce y protege a tus clientes',
    body: 'Cada reserva alimenta automáticamente un CRM práctico para el trabajo diario.',
    points: [
      'Buscador, filtro de ausencias, historial, gasto, notas y fidelidad.',
      'Bloqueo y desbloqueo manual de clientes.',
      'Límites de ausencias, citas activas, reservas del mismo día y cambios online.',
      'Bloqueo automático al superar el máximo de ausencias definido.',
    ],
  },
  {
    plan: 'pro',
    title: 'Mide y recupera negocio',
    body: 'El resumen convierte las citas en decisiones concretas para llenar mejor la agenda.',
    points: [
      'Ingresos, citas, ticket medio, horas punta y evolución mensual.',
      'Rendimiento por empleado, recurrentes frente a nuevos y tasa de ausencias.',
      'Lista de espera, recordatorio para volver y solicitud de reseñas.',
      'Fidelización opcional con visitas y recompensa elegidas por el negocio.',
    ],
  },
  {
    title: 'Controla cuenta y facturación',
    body: 'La suscripción y los avisos se gestionan sin salir del producto.',
    points: [
      'Pago, facturas y cancelación mediante el portal seguro de Stripe.',
      'Datos fiscales adaptados a España y Andorra.',
      'Notificaciones Web Push y PWA instalable en el móvil.',
      'Un mes gratis cuando otro negocio se suscribe con tu código.',
    ],
  },
];

const CUSTOMER_STEPS: JourneyStep[] = [
  {
    title: 'Accede con una cuenta real',
    body: 'Reservar requiere sesión para proteger la agenda frente a reservas falsas y conservar el historial del cliente.',
    points: [
      'Registro e inicio de sesión con Google o correo y contraseña.',
      'La sesión permanece iniciada en el dispositivo.',
      'Antes de confirmar, Korttes muestra con qué cuenta se está reservando y permite cambiarla.',
    ],
  },
  {
    title: 'Reserva desde el enlace o el QR',
    body: 'No hace falta buscar el negocio dentro de un marketplace ni descargar otra aplicación.',
    points: [
      'Consulta el perfil, la dirección, el teléfono y los avisos del establecimiento.',
      'Elige servicio, día, profesional y hora, en ese orden.',
      'La duración completa del servicio queda ocupada para evitar solapamientos.',
    ],
  },
  {
    title: 'Recibe una hora realmente disponible',
    body: 'Cada opción se calcula en ese momento con todas las reglas configuradas por el negocio.',
    points: [
      'Horarios del salón y del profesional, descansos, festivos y bloqueos.',
      'Servicios que realiza cada profesional y citas que ya están ocupando tiempo.',
      'Límites de citas activas, ausencias y reservas para el mismo día.',
    ],
  },
  {
    title: 'Gestiona la cita desde Mis reservas',
    body: 'El cliente mantiene el control sin llamar mientras se encuentre dentro del plazo permitido.',
    points: [
      'Consulta próximas citas, anteriores, canceladas y ausencias.',
      'Añade la cita al calendario del teléfono.',
      'Mueve la reserva sin perder la hora original hasta confirmar la nueva.',
      'Cancela indicando un motivo o contacta con el negocio cuando el plazo ya terminó.',
    ],
  },
  {
    title: 'Vuelve sin empezar de cero',
    body: 'La lista de espera y la fidelización aparecen cuando el negocio tiene Pro y decide activarlas. La cuenta del cliente sigue siendo gratuita.',
    points: [
      'Lista de espera y aviso Push cuando se libera un hueco compatible.',
      'Tarjeta de fidelidad digital con la recompensa definida por el establecimiento.',
      'Recordatorio para volver y valoración después de la visita.',
      'Instalación opcional como PWA para entrar y recibir avisos más rápido.',
    ],
  },
];

const WORKER_STEPS: JourneyStep[] = [
  {
    title: 'Crea una cuenta gratuita de trabajador',
    body: 'Es un tercer perfil independiente: no necesita abrir una peluquería ni contratar una suscripción.',
    points: [
      'Registro autónomo con Google o correo.',
      'El perfil puede existir aunque todavía no pertenezca a ningún salón.',
      'Korttes genera un UID personal que no cambia al cambiar de trabajo.',
    ],
  },
  {
    title: 'Únete por invitación o mediante tu UID',
    body: 'La vinculación no comparte contraseñas ni convierte al trabajador en propietario del negocio.',
    points: [
      'El salón puede añadir el UID desde su panel.',
      'Un enlace de invitación enlaza la cuenta durante el registro o después.',
      'La misma cuenta puede estar vinculada a más de un establecimiento.',
    ],
  },
  {
    title: 'Consulta únicamente tu trabajo',
    body: 'La agenda del trabajador reúne las próximas citas que tiene asignadas en todos sus salones.',
    points: [
      'Fecha, hora, cliente, servicio y establecimiento.',
      'Perfil personal y nombre visible para clientes.',
      'El salón decide su horario, servicios, disponibilidad y si aparece activo.',
    ],
  },
  {
    title: 'Permisos separados por diseño',
    body: 'Ser parte de un equipo nunca permite administrar ese negocio.',
    points: [
      'Sin acceso a facturación, estadísticas o configuración del salón.',
      'Sin acceso al CRM completo ni a las citas de otros profesionales.',
      'El propietario puede quitarlo del equipo sin borrar su cuenta personal.',
    ],
  },
];

const BUSINESS_SCREENS: ProductScreen[] = [
  {
    src: '/landing/flows/negocio-agenda.webp',
    alt: 'Agenda diaria de Korttes con una columna por profesional y citas distribuidas por hora',
    label: 'Agenda diaria',
  },
  {
    src: '/landing/flows/negocio-estadisticas.webp',
    alt: 'Resumen del negocio en Korttes con ingresos, citas y estadísticas',
    label: 'Resumen y estadísticas',
  },
];

const CUSTOMER_SCREENS: ProductScreen[] = [
  {
    src: '/landing/flows/cliente-servicio.webp',
    alt: 'Pantalla de Korttes donde el cliente elige el servicio',
    label: '1 · Servicio',
  },
  {
    src: '/landing/flows/cliente-fecha.webp',
    alt: 'Calendario de Korttes donde el cliente elige el día',
    label: '2 · Día',
  },
  {
    src: '/landing/flows/cliente-profesional.webp',
    alt: 'Pantalla de Korttes donde el cliente elige profesional',
    label: '3 · Profesional',
  },
  {
    src: '/landing/flows/cliente-hora.webp',
    alt: 'Pantalla de Korttes donde el cliente elige una hora disponible',
    label: '4 · Hora',
  },
  {
    src: '/landing/flows/cliente-confirmada.webp',
    alt: 'Confirmación de una reserva en Korttes',
    label: '5 · Confirmación',
  },
  {
    src: '/landing/flows/cliente-mis-reservas.webp',
    alt: 'Panel Mis reservas de Korttes con fidelidad, próxima cita y lista de espera',
    label: '6 · Gestión',
  },
];

const WORKER_SCREENS: ProductScreen[] = [
  {
    src: '/landing/flows/trabajador-panel.webp',
    alt: 'Panel de trabajador en Korttes con UID, salones vinculados, agenda y perfil',
    label: 'Panel del trabajador',
  },
];

export function CompleteProductTour({ t }: { t: Translate }) {
  return (
    <section id="guia-perfiles" className="scroll-mt-24 border-t border-hairline py-24 sm:py-32">
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-80px' }}
          transition={{ duration: 0.45 }}
          className="max-w-4xl"
        >
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-muted">
            {t('El recorrido completo')}
          </p>
          <h2 className="mt-4 font-display text-4xl font-bold leading-tight tracking-[-0.05em] sm:text-6xl">
            {t('Tres perfiles. Un negocio siempre sincronizado.')}
          </h2>
          <p className="mt-6 max-w-3xl text-lg leading-relaxed text-muted">
            {t(
              'El negocio configura las reglas, el cliente reserva y el trabajador recibe su cita. Cada persona ve exactamente lo que necesita.',
            )}
          </p>
          <p className="mt-4 max-w-3xl text-sm leading-relaxed text-muted">
            {t(
              'La agenda, las reservas y la ficha básica de clientes están en Gratis. Equipo, CRM completo, estadísticas avanzadas, lista de espera y fidelización requieren Pro. Las capturas muestran también funciones Pro.',
            )}
          </p>
        </motion.div>

        <RoleRelay t={t} />

        <nav
          aria-label={t('Flujos por perfil')}
          className="sticky top-[calc(env(safe-area-inset-top)+4rem)] z-30 mt-10 flex gap-2 overflow-x-auto rounded-2xl border border-hairline bg-paper/90 p-2 shadow-lg backdrop-blur-xl [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          <RoleLink href="#flujo-negocio" icon={BriefcaseBusiness} label={t('Negocio')} />
          <RoleLink href="#flujo-cliente" icon={CircleUserRound} label={t('Cliente')} />
          <RoleLink href="#flujo-trabajador" icon={UserRound} label={t('Trabajador')} />
        </nav>

        <div className="mt-16 flex flex-col gap-24 sm:mt-24 sm:gap-32">
          <RoleChapter
            id="flujo-negocio"
            number="01"
            profileName="Negocio"
            title="Todo el negocio en una sola agenda"
            intro="El propietario controla la presencia pública, la operativa, el equipo, los clientes y la suscripción desde su panel."
            permission="Control completo del establecimiento"
            icon={Store}
            tone="paper"
            steps={BUSINESS_STEPS}
            screens={BUSINESS_SCREENS}
            t={t}
          />
          <RoleChapter
            id="flujo-cliente"
            number="02"
            profileName="Cliente"
            title="De descubrir un servicio a gestionar la cita"
            intro="El cliente reserva desde el enlace del establecimiento, conserva su historial y puede ocuparse de los cambios permitidos sin llamar."
            permission="Solo sus datos, reservas y recompensas"
            icon={CircleUserRound}
            tone="ink"
            steps={CUSTOMER_STEPS}
            screens={CUSTOMER_SCREENS}
            t={t}
          />
          <RoleChapter
            id="flujo-trabajador"
            number="03"
            profileName="Trabajador"
            title="Su agenda, sin las llaves del negocio"
            intro="El profesional tiene identidad propia y puede cambiar de establecimiento sin perder su cuenta, pero nunca entra en la administración del salón."
            permission="Solo su perfil y sus citas asignadas"
            icon={UserRound}
            tone="lime"
            steps={WORKER_STEPS}
            screens={WORKER_SCREENS}
            t={t}
          />
        </div>

        <div className="mt-24 grid gap-7 rounded-[2rem] bg-ink p-7 text-paper sm:p-10 lg:grid-cols-[1fr_auto] lg:items-end">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-lime">
              {t('Una cuenta, el perfil que necesites')}
            </p>
            <h3 className="mt-3 max-w-3xl font-display text-3xl font-bold uppercase leading-[0.95] tracking-[-0.04em] sm:text-5xl">
              {t('Empieza por tu negocio y conecta al equipo cuando estés listo.')}
            </h3>
            <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-paper/60">
              {t(
                'Tus clientes y trabajadores acceden gratis. El negocio puede empezar con Gratis o activar Pro por 16,99 € al mes.',
              )}
            </p>
          </div>
          <a
            href="/register"
            className="flex h-14 shrink-0 items-center justify-center gap-2 rounded-full bg-lime px-7 font-display font-bold text-ink transition-transform hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-lime"
          >
            {t('Crear mi negocio')}
            <ArrowRight className="size-4" />
          </a>
        </div>
      </div>
    </section>
  );
}

function RoleRelay({ t }: { t: Translate }) {
  const nodes = [
    {
      icon: Store,
      title: 'El negocio prepara',
      body: 'Horarios, servicios, equipo y reglas',
    },
    {
      icon: CalendarCheck2,
      title: 'El cliente reserva',
      body: 'Servicio, día, profesional y hora',
    },
    {
      icon: BadgeCheck,
      title: 'El equipo lo recibe',
      body: 'Una cita, en la agenda correcta',
    },
  ] as const;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-80px' }}
      transition={{ duration: 0.5 }}
      className="relative mt-12 grid overflow-hidden rounded-[2rem] border border-hairline bg-surface md:grid-cols-3"
    >
      <div className="pointer-events-none absolute top-[52px] right-[16%] left-[16%] hidden h-px bg-hairline md:block">
        <span className="absolute top-1/2 left-1/2 size-2 -translate-1/2 rounded-full bg-lime ring-8 ring-lime/20" />
      </div>
      {nodes.map(({ icon: Icon, title, body }, index) => (
        <div
          key={title}
          className="relative flex gap-4 border-b border-hairline p-5 last:border-b-0 md:block md:border-r md:border-b-0 md:p-7 md:last:border-r-0"
        >
          <span className="relative z-10 flex size-12 shrink-0 items-center justify-center rounded-2xl bg-paper ring-8 ring-surface">
            <Icon className="size-5" />
          </span>
          <div className="md:mt-8">
            <p className="font-display text-lg font-bold">{t(title)}</p>
            <p className="mt-1 text-sm leading-relaxed text-muted">{t(body)}</p>
          </div>
          {index < nodes.length - 1 ? (
            <ArrowRight className="absolute right-5 bottom-5 hidden size-4 text-muted md:block" />
          ) : null}
        </div>
      ))}
    </motion.div>
  );
}

function RoleLink({
  href,
  icon: Icon,
  label,
}: {
  href: string;
  icon: typeof Store;
  label: string;
}) {
  return (
    <a
      href={href}
      className="flex h-11 min-w-max flex-1 items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold transition-colors hover:bg-surface focus-visible:outline-2 focus-visible:outline-ink"
    >
      <Icon className="size-4" />
      {label}
    </a>
  );
}

function RoleChapter({
  id,
  number,
  profileName,
  title,
  intro,
  permission,
  icon: Icon,
  tone,
  steps,
  screens,
  t,
}: RoleChapterProps) {
  const dark = tone === 'ink';
  const chapterClass = dark
    ? 'bg-ink text-paper'
    : tone === 'lime'
      ? 'bg-lime text-ink'
      : 'border border-hairline bg-surface text-ink';
  const mutedClass = dark ? 'text-paper/60' : 'text-muted';
  const cardClass = dark
    ? 'border-white/10 bg-white/[0.06]'
    : tone === 'lime'
      ? 'border-ink/15 bg-paper/90'
      : 'border-hairline bg-paper';

  return (
    <motion.article
      id={id}
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-70px' }}
      transition={{ duration: 0.5 }}
      className={`scroll-mt-40 overflow-hidden rounded-[2.25rem] ${chapterClass}`}
    >
      <header className="grid gap-8 p-6 sm:p-10 lg:grid-cols-[0.34fr_1fr] lg:gap-14 lg:p-14">
        <div>
          <div className="flex items-center gap-3">
            <span
              className={`flex size-12 items-center justify-center rounded-2xl ${dark ? 'bg-lime text-ink' : 'bg-ink text-paper'}`}
            >
              <Icon className="size-5" />
            </span>
            <span className={`font-display text-sm font-bold ${mutedClass}`}>{number}</span>
          </div>
          <p className="mt-5 font-display text-xl font-bold">{t(profileName)}</p>
        </div>
        <div>
          <h3 className="max-w-4xl font-display text-4xl font-bold leading-tight tracking-[-0.05em] sm:text-6xl">
            {t(title)}
          </h3>
          <p className={`mt-5 max-w-3xl text-lg leading-relaxed ${mutedClass}`}>{t(intro)}</p>
          <div
            className={`mt-6 inline-flex items-center gap-2 rounded-full border px-3 py-2 text-xs font-bold ${dark ? 'border-white/15 bg-white/[0.06]' : 'border-ink/15 bg-white/30'}`}
          >
            <LockKeyhole className="size-3.5" />
            {t(permission)}
          </div>
        </div>
      </header>

      <ScreenGallery screens={screens} dark={dark} t={t} />

      <div className="grid gap-4 p-5 sm:p-8 md:grid-cols-2 lg:p-12">
        {steps.map((step, index) => (
          <motion.section
            key={step.title}
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-60px' }}
            transition={{ duration: 0.38, delay: Math.min(index * 0.025, 0.14) }}
            className={`rounded-3xl border p-5 sm:p-6 ${cardClass}`}
          >
            <div className="flex items-center justify-between gap-4">
              <span className={`font-display text-xs font-bold ${mutedClass}`}>
                {String(index + 1).padStart(2, '0')}
              </span>
              <span className={`h-px flex-1 ${dark ? 'bg-white/10' : 'bg-ink/10'}`} />
              {step.plan === 'pro' ? (
                <span className="rounded-full bg-ink px-2 py-1 text-[10px] font-bold text-lime">
                  Korttes Pro
                </span>
              ) : null}
            </div>
            <h4 className="mt-7 font-display text-2xl font-bold leading-tight tracking-tight">
              {t(step.title)}
            </h4>
            <p className={`mt-3 text-[15px] leading-relaxed ${mutedClass}`}>{t(step.body)}</p>
            <ul className="mt-5 flex flex-col gap-3">
              {step.points.map((point) => (
                <li key={point} className="flex gap-2.5 text-sm leading-relaxed">
                  <span
                    className={`mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full ${dark ? 'bg-lime text-ink' : 'bg-ink text-paper'}`}
                  >
                    <Check className="size-3" strokeWidth={3} />
                  </span>
                  <span>{t(point)}</span>
                </li>
              ))}
            </ul>
          </motion.section>
        ))}
      </div>
    </motion.article>
  );
}

function ScreenGallery({
  screens,
  dark,
  t,
}: {
  screens: ProductScreen[];
  dark: boolean;
  t: Translate;
}) {
  return (
    <div className={`${dark ? 'bg-black/25' : 'bg-ink'} py-7 sm:py-10`}>
      <div className="mb-5 flex items-center justify-between gap-5 px-6 sm:px-10">
        <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-paper/60">
          <Link2 className="size-3.5 text-lime" />
          {t('Pantallas reales del flujo')}
        </p>
        {screens.length > 2 ? (
          <span className="text-xs text-paper/45">{t('Desliza para verlas todas')} →</span>
        ) : null}
      </div>
      <div
        className={`flex snap-x snap-mandatory gap-5 overflow-x-auto px-6 pb-3 [scrollbar-color:#CCFF00_transparent] sm:px-10 ${screens.length <= 2 ? 'lg:justify-center' : ''}`}
      >
        {screens.map((screen, index) => (
          <figure
            key={screen.src}
            className="w-[72vw] max-w-[270px] min-w-[245px] snap-center sm:min-w-[260px]"
          >
            <div
              className={`overflow-hidden rounded-[2rem] border-[7px] border-ink bg-paper shadow-2xl ${index % 2 === 0 ? '-rotate-[1.2deg]' : 'rotate-[1.2deg]'}`}
            >
              <img
                src={screen.src}
                alt={t(screen.alt)}
                width={390}
                height={844}
                loading="lazy"
                decoding="async"
                className="block aspect-[390/844] w-full object-cover"
              />
            </div>
            <figcaption className="mt-4 text-center font-display text-sm font-bold text-paper">
              {t(screen.label)}
            </figcaption>
          </figure>
        ))}
      </div>
    </div>
  );
}
