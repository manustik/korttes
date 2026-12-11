import { FREE_MONTHLY_BOOKING_LIMIT, PRO_PRICE_CENTS } from '@korttes/shared';
import { Link } from '@tanstack/react-router';
import {
  ArrowDown,
  ArrowRight,
  BellRing,
  CalendarDays,
  Check,
  ChevronDown,
  CircleUserRound,
  Gift,
  Menu,
  Pause,
  Play,
  Plus,
  ShieldCheck,
  Store,
  UserRound,
  Users,
  X,
} from 'lucide-react';
import { MotionConfig, motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { FaGithub } from 'react-icons/fa6';
import { CompleteProductTour } from '@/components/marketing/complete-product-tour';
import { useLandingMotion } from '@/components/marketing/use-landing-motion';
import { LangToggle } from '@/components/ui/lang-toggle';
import { SeoMeta } from '@/components/ui/seo-meta';
import { useI18n } from '@/lib/i18n';
import { openInstallGuide } from '@/lib/install';
import { useScreenTheme } from '@/lib/use-screen-theme';
import '@/styles/landing.css';

type Translate = (key: string) => string;

const GITHUB_URL = 'https://github.com/manustik/korttes';
const SELF_HOST_URL = `${GITHUB_URL}#quick-start`;
const LICENSE_URL = `${GITHUB_URL}/blob/main/LICENSE`;

const ROLES = [
  {
    id: 'negocio',
    label: 'Tu negocio',
    icon: Store,
    title: 'Todo tu día, de un vistazo.',
    description:
      'Tu agenda, los servicios y cada cliente en su sitio. Añade también a quien llega sin cita y bloquea tiempo cuando lo necesites.',
    points: [
      'Reservas online y manuales',
      'Servicios con tus nombres, tiempos y precios',
      'Equipo y estadísticas avanzadas con Pro',
    ],
    image: 'negocio-agenda',
    alt: 'Agenda real de Korttes Pro con citas y columnas por profesional',
    caption: 'Agenda del negocio · Vista de Korttes Pro',
    action: 'Crear mi negocio gratis',
    path: '/register',
  },
  {
    id: 'cliente',
    label: 'Tus clientes',
    icon: CircleUserRound,
    title: 'La próxima cita, sin una llamada.',
    description:
      'Tus clientes abren tu enlace, eligen servicio y reservan un hueco disponible. Desde su cuenta pueden consultar y gestionar sus citas según tus reglas.',
    points: [
      'Acceso con Google o correo',
      'Servicio, día, profesional y hora',
      'Su cuenta es siempre gratuita',
    ],
    image: 'cliente-servicio',
    alt: 'Pantalla real de Korttes para elegir un servicio y reservar online',
    caption: 'Reserva online · Perfil de cliente',
    action: 'Acceso para clientes',
    path: '/cliente',
  },
  {
    id: 'trabajador',
    label: 'Tu equipo',
    icon: UserRound,
    title: 'Su agenda. Su cuenta. Tu control.',
    description:
      'Cada profesional accede a sus citas y su perfil, sin entrar en los ajustes de tu negocio. Conecta al equipo por invitación o por su UID con Pro.',
    points: [
      'Una identidad propia, incluso al cambiar de salón',
      'Solo sus citas y los permisos que le das',
      'Cuenta de trabajador gratuita; equipo incluido en Pro',
    ],
    image: 'trabajador-panel',
    alt: 'Panel real de trabajador de Korttes con su UID y agenda asignada',
    caption: 'Panel del trabajador · Equipo con Korttes Pro',
    action: 'Acceso para trabajadores',
    path: '/trabajador',
  },
] as const;

const FREE_FEATURES = [
  '1 profesional y 30 citas al mes',
  'Agenda, reservas online y manuales',
  'Servicios personalizados, enlace y QR',
  'Clientes e historial básico',
  'Avisos Push y protección básica',
  'Sin tarjeta y sin caducidad',
];
const PRO_FEATURES = [
  'Todo lo de Gratis, sin límite de citas',
  'Equipo y horarios por profesional',
  'CRM completo y estadísticas avanzadas',
  'Fidelización con tu propia recompensa',
  'Lista de espera y recordatorios para volver',
  'Protección avanzada y herramientas de gestión',
];
const PRO_HIGHLIGHTS = [
  {
    icon: Users,
    title: 'Un equipo bien coordinado',
    body: 'Horarios individuales, servicios asignados y cuentas propias. Cada profesional sabe qué le toca.',
  },
  {
    icon: Gift,
    title: 'Motivos para volver',
    body: 'CRM, lista de espera y fidelización opcional. Tú eliges la recompensa y cuándo la recibe el cliente.',
  },
  {
    icon: ShieldCheck,
    title: 'Menos huecos perdidos',
    body: 'Configura confirmaciones, límites y reglas de cancelación. Gestiona las ausencias y los clientes bloqueados.',
  },
  {
    icon: BellRing,
    title: 'Más información. Menos ruido.',
    body: 'Estadísticas de ingresos, citas y rendimiento. Avisos Push en la app instalada, sin pagar por cada mensaje.',
  },
];
const FAQS = [
  {
    q: '¿Gratis es una prueba de unos días?',
    a: 'No. El plan Gratis no caduca y no requiere tarjeta: incluye un profesional y 30 citas por mes natural. Puedes pasar a Pro cuando necesites más capacidad o herramientas avanzadas.',
  },
  {
    q: '¿Cómo se cuentan las 30 citas?',
    a: 'Cuentan las citas online y manuales en el mes de su fecha, no en el mes en que las creas. Las citas canceladas no consumen el cupo. Al llegar al límite puedes gestionar lo que ya tienes; para añadir más citas en ese mes necesitas Pro.',
  },
  {
    q: '¿Mis clientes tienen que descargar una app?',
    a: 'No. Pueden reservar desde tu enlace con Google o correo y contraseña. Para recibir notificaciones Push pueden añadir Korttes a su pantalla de inicio; la app incluye una guía paso a paso, también para iPhone.',
  },
  {
    q: '¿Pagan también mis clientes y trabajadores?',
    a: 'No. Sus cuentas son gratuitas. Pro corresponde al negocio e incluye la gestión del equipo. Cada trabajador ve sus citas y su perfil, sin acceso a tu facturación ni a los ajustes del establecimiento.',
  },
  {
    q: '¿Hay comisiones o permanencia?',
    a: 'No cobramos comisión por reserva y no hay permanencia. Pro se renueva mensualmente. Puedes cancelar cuando quieras: mantienes Pro hasta el final del periodo contratado y después vuelves a Gratis.',
  },
  {
    q: '¿Pierdo mis datos si vuelvo a Gratis?',
    a: 'No se borran tus clientes, equipo ni citas existentes. Gratis permite nuevas reservas con un profesional y hasta 30 citas al mes. Las herramientas avanzadas vuelven a estar disponibles al activar Pro.',
  },
  {
    q: '¿Sirve para mi peluquería o barbería?',
    a: 'Sí. Tú defines los nombres, precios y duración de los servicios, incluidos los combos. También puedes usar Korttes en un centro de estética que reserve por tiempo y profesional.',
  },
] as const;
const NAV_LINKS = [
  ['#producto', 'La app'],
  ['#como-funciona', 'Cómo funciona'],
  ['#precio', 'Planes'],
  ['#open-source', 'Open source'],
  ['#preguntas', 'Preguntas'],
] as const;

function Brand({ t }: { t: Translate }) {
  return (
    <Link to="/" className="landing-brand" aria-label={t('Korttes, inicio')}>
      <img src="/favicon.svg" width="34" height="34" alt="" />
      <span>korttes</span>
    </Link>
  );
}

function PhoneScreen({
  image,
  alt,
  eager = false,
}: {
  image: string;
  alt: string;
  eager?: boolean;
}) {
  return (
    <div className="landing-phone">
      <img
        src={`/landing/flows/${image}.webp`}
        alt={alt}
        width="390"
        height="844"
        loading={eager ? 'eager' : 'lazy'}
        fetchPriority={eager ? 'high' : 'auto'}
        decoding="async"
      />
    </div>
  );
}

export function MarketingLanding({ referralCode }: { referralCode?: string }) {
  const { t, lang } = useI18n();
  const [menuOpen, setMenuOpen] = useState(false);
  const [roleIndex, setRoleIndex] = useState(0);
  const [motionEnabled, setMotionEnabled] = useState(true);
  const landingRef = useRef<HTMLDivElement>(null);
  useLandingMotion(landingRef, motionEnabled);
  const money = (cents: number) =>
    new Intl.NumberFormat(lang === 'ca' ? 'ca-ES' : 'es-ES', {
      style: 'currency',
      currency: 'EUR',
      maximumFractionDigits: cents === 0 ? 0 : 2,
    }).format(cents / 100);
  useScreenTheme('light');

  useEffect(() => {
    if (referralCode) localStorage.setItem('korttes.ref', referralCode.toUpperCase());
  }, [referralCode]);
  useEffect(() => {
    if (!menuOpen) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [menuOpen]);

  return (
    <MotionConfig reducedMotion="user">
      <div className="landing-page" ref={landingRef}>
        <div className="landing-scroll-progress" aria-hidden="true" />
        <SeoMeta
          title={t('Software de reservas para peluquerías y barberías | Korttes')}
          description={t(
            'Agenda y reservas online para peluquerías y barberías. Empieza gratis con 1 profesional y 30 citas al mes. Pro por 16,99 €/mes, sin comisiones.',
          )}
          path="/"
        />
        <a className="landing-skip" href="#contenido">
          {t('Saltar al contenido')}
        </a>
        <header className="landing-header">
          <div className="landing-nav">
            <Brand t={t} />
            <nav className="landing-desktop-nav" aria-label={t('Navegación principal')}>
              {NAV_LINKS.map(([href, text]) => (
                <a key={href} href={href}>
                  {t(text)}
                </a>
              ))}
            </nav>
            <div className="landing-nav-actions">
              <a
                className="landing-github"
                href={GITHUB_URL}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="GitHub"
              >
                <FaGithub size={19} />
              </a>
              <Link to="/login" className="landing-login">
                {t('Entrar')}
              </Link>
              <Link
                to="/register"
                className="landing-button landing-button-small landing-button-dark"
              >
                {t('Empezar gratis')}
              </Link>
              <button
                type="button"
                className="landing-menu-button"
                aria-label={t(menuOpen ? 'Cerrar menú' : 'Abrir menú')}
                aria-expanded={menuOpen}
                aria-controls="landing-mobile-nav"
                onClick={() => setMenuOpen(!menuOpen)}
              >
                {menuOpen ? <X size={21} /> : <Menu size={21} />}
              </button>
            </div>
          </div>
          <nav
            id="landing-mobile-nav"
            hidden={!menuOpen}
            className="landing-mobile-nav"
            aria-label={t('Navegación móvil')}
          >
            {NAV_LINKS.map(([href, text]) => (
              <a key={href} href={href} onClick={() => setMenuOpen(false)}>
                {t(text)}
              </a>
            ))}
            <Link to="/login" onClick={() => setMenuOpen(false)}>
              {t('Entrar en mi cuenta')}
            </Link>
            <a
              href={GITHUB_URL}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setMenuOpen(false)}
            >
              GitHub
            </a>
            <LangToggle />
          </nav>
        </header>

        <main id="contenido">
          <section className="landing-hero landing-shell">
            <div className="landing-hero-copy">
              <a
                className="landing-open-badge"
                href={GITHUB_URL}
                target="_blank"
                rel="noopener noreferrer"
              >
                <FaGithub size={14} />
                {t('Open source · Apache-2.0')}
              </a>
              <p className="landing-audience">
                <span />
                {t('Para peluquerías, barberías y quienes empiezan por su cuenta.')}
              </p>
              <h1>
                {t('Tu negocio,')}
                <br />
                {t('sin enredos.')}
              </h1>
              <p className="landing-lead">
                {t(
                  'Menos mensajes para cuadrar citas. Más tiempo para hacer lo que mejor se te da. Tu agenda, tus clientes y tu equipo, en Korttes.',
                )}
              </p>
              <div className="landing-hero-actions">
                <Link to="/register" className="landing-button landing-button-lime">
                  {t('Crear mi agenda gratis')}
                  <ArrowRight size={18} />
                </Link>
                <a href="#producto" className="landing-text-link">
                  {t('Conoce la app')}
                  <ArrowDown size={17} />
                </a>
              </div>
              <p className="landing-hero-reassurance">
                <Check size={15} />
                {t('Sin tarjeta. Sin comisiones. Sin fecha de caducidad.')}
              </p>
              <a href="#precio" className="landing-hero-plan-note">
                <strong>{t('Gratis')}</strong>
                <span>
                  1 {t('profesional')} / {FREE_MONTHLY_BOOKING_LIMIT} {t('citas al mes')}
                </span>
                <ArrowRight size={16} />
              </a>
            </div>
            <figure className="landing-hero-visual">
              <div className="landing-hero-orbit" aria-hidden="true" />
              <div className="landing-visual-header">
                <span className="landing-live-dot" />
                {t('Tu día, en orden.')}
                <CalendarDays size={18} />
                <button
                  type="button"
                  className="landing-motion-toggle"
                  onClick={() => setMotionEnabled(!motionEnabled)}
                  aria-label={t(motionEnabled ? 'Pausar animaciones' : 'Activar animaciones')}
                  title={t(motionEnabled ? 'Pausar animaciones' : 'Activar animaciones')}
                >
                  {motionEnabled ? <Pause size={15} /> : <Play size={15} />}
                </button>
              </div>
              <div className="landing-hero-phones">
                <div className="landing-hero-client">
                  <PhoneScreen
                    image="cliente-servicio"
                    alt={t('Página real de Korttes donde los clientes eligen un servicio')}
                    eager
                  />
                </div>
                <div className="landing-hero-agenda">
                  <PhoneScreen
                    image="negocio-agenda"
                    alt={t('Agenda real de Korttes Pro con citas y columnas por profesional')}
                    eager
                  />
                </div>
              </div>
              <figcaption>
                <span>{t('Reservar y organizar. En la misma app.')}</span>
                <span>{t('Pantallas reales · Vista Pro')}</span>
              </figcaption>
            </figure>
          </section>
          <section className="landing-promise-strip" aria-label={t('Lo esencial de Korttes')}>
            <div className="landing-shell">
              <span>
                <CalendarDays size={18} />
                {t('Reservas desde tu enlace')}
              </span>
              <span>
                <Users size={18} />
                {t('Clientes y equipo conectados')}
              </span>
              <span>
                <ShieldCheck size={18} />
                {t('Tus reglas. Tu control.')}
              </span>
              <span>
                <Check size={18} />
                {t('0 € de comisión por cita')}
              </span>
            </div>
          </section>

          <section id="producto" className="landing-section landing-shell">
            <div className="landing-section-heading">
              <h2>
                {t('Una app.')}
                <br />
                {t('Cada persona en su sitio.')}
              </h2>
              <p>
                {t(
                  'No hace falta que todos vean lo mismo. Hace falta que todo encaje: quien organiza, quien reserva y quien hace el trabajo.',
                )}
              </p>
            </div>
            <div
              className="landing-role-tabs"
              role="tablist"
              aria-label={t('Descubre los perfiles de Korttes')}
            >
              {ROLES.map(({ id, label, icon: Icon }, index) => (
                <button
                  key={id}
                  id={`tab-${id}`}
                  type="button"
                  role="tab"
                  aria-selected={roleIndex === index}
                  aria-controls={`panel-${id}`}
                  tabIndex={roleIndex === index ? 0 : -1}
                  onClick={() => setRoleIndex(index)}
                  onKeyDown={(event) => {
                    const next =
                      event.key === 'ArrowRight'
                        ? (index + 1) % ROLES.length
                        : event.key === 'ArrowLeft'
                          ? (index + ROLES.length - 1) % ROLES.length
                          : event.key === 'Home'
                            ? 0
                            : event.key === 'End'
                              ? ROLES.length - 1
                              : null;
                    if (next !== null) {
                      event.preventDefault();
                      setRoleIndex(next);
                      document.getElementById(`tab-${ROLES[next]?.id}`)?.focus();
                    }
                  }}
                >
                  <Icon size={18} />
                  {t(label)}
                </button>
              ))}
            </div>
            {ROLES.map((role, index) => (
              <div
                key={role.id}
                className="landing-role-panel"
                role="tabpanel"
                id={`panel-${role.id}`}
                aria-labelledby={`tab-${role.id}`}
                hidden={roleIndex !== index}
              >
                <motion.div
                  className="landing-role-copy"
                  initial={false}
                  animate={{
                    opacity: roleIndex === index ? 1 : 0,
                    y: roleIndex === index ? 0 : 12,
                  }}
                  transition={{ duration: 0.3 }}
                >
                  <h3>{t(role.title)}</h3>
                  <p>{t(role.description)}</p>
                  <ul>
                    {role.points.map((point) => (
                      <li key={point}>
                        <Check size={17} />
                        {t(point)}
                      </li>
                    ))}
                  </ul>
                  <Link to={role.path} className="landing-text-link">
                    {t(role.action)}
                    <ArrowRight size={17} />
                  </Link>
                </motion.div>
                <motion.figure
                  className="landing-role-screen"
                  initial={false}
                  animate={{
                    opacity: roleIndex === index ? 1 : 0,
                    y: roleIndex === index ? 0 : 22,
                  }}
                  transition={{ duration: 0.45 }}
                >
                  <PhoneScreen image={role.image} alt={t(role.alt)} />
                  <figcaption>{t(role.caption)}</figcaption>
                </motion.figure>
              </div>
            ))}
          </section>

          <section id="como-funciona" className="landing-start-section">
            <div className="landing-shell landing-section">
              <div className="landing-section-heading">
                <h2>
                  {t('De “¿a qué hora?”')}
                  <br />
                  {t('a “nos vemos el martes”.')}
                </h2>
                <p>
                  {t(
                    'Empieza con lo esencial. No necesitas una tarjeta ni decidir hoy cómo será tu negocio mañana.',
                  )}
                </p>
              </div>
              <div className="landing-step-track" aria-hidden="true">
                <span />
              </div>
              <ol className="landing-steps">
                {[
                  [
                    'Crea tu espacio',
                    'Añade el nombre de tu negocio, tus horarios y tu primer profesional. Gratis desde el principio.',
                  ],
                  [
                    'Pon tus servicios',
                    'Tú eliges los nombres, tiempos y precios. Corte, color, barba o un combo: la agenda se adapta a ti.',
                  ],
                  [
                    'Comparte y recibe reservas',
                    'Pon tu enlace o QR en Instagram, WhatsApp o en el local. Tus clientes eligen un hueco y tú lo ves en la agenda.',
                  ],
                ].map(([title, body], index) => (
                  <li key={title}>
                    <span className="landing-step-number">{index + 1}</span>
                    <h3>{t(title ?? '')}</h3>
                    <p>{t(body ?? '')}</p>
                  </li>
                ))}
              </ol>
              <details className="landing-complete-guide">
                <summary>
                  <div>
                    <strong>{t('¿Quieres conocer cada detalle?')}</strong>
                    <span>
                      {t(
                        'La guía completa del negocio, el cliente y el trabajador, con capturas reales.',
                      )}
                    </span>
                  </div>
                  <Plus size={24} />
                </summary>
                <CompleteProductTour t={t} />
              </details>
            </div>
          </section>

          <section className="landing-pro-section landing-section">
            <div className="landing-shell">
              <div className="landing-pro-intro">
                <span className="landing-pro-badge">Korttes Pro</span>
                <h2>
                  {t('Cuando crezcas,')}
                  <br />
                  {t('tu agenda crece contigo.')}
                </h2>
                <p>
                  {t(
                    'Más citas, más personas y una visión más completa de tu negocio. Las herramientas para dar el siguiente paso, sin pagar por cada reserva.',
                  )}
                </p>
              </div>
              <div className="landing-pro-features">
                {PRO_HIGHLIGHTS.map(({ icon: Icon, title, body }) => (
                  <article key={title}>
                    <Icon size={25} strokeWidth={1.5} />
                    <h3>{t(title)}</h3>
                    <p>{t(body)}</p>
                  </article>
                ))}
              </div>
              <a href="#precio" className="landing-text-link">
                {t('Ver qué incluye cada plan')}
                <ArrowRight size={17} />
              </a>
            </div>
          </section>

          <section id="precio" className="landing-section landing-shell">
            <div className="landing-price-heading">
              <h2>{t('Gratis para empezar. Pro para crecer.')}</h2>
              <p>
                {t(
                  'La diferencia está en lo que necesitas, no en quién eres. Tú eliges cuándo dar el paso.',
                )}
              </p>
            </div>
            <div className="landing-plans">
              <article className="landing-plan" data-plan="free">
                <div className="landing-plan-name">
                  <h3>{t('Gratis')}</h3>
                  <span>{t('A tu ritmo')}</span>
                </div>
                <p className="landing-plan-description">
                  {t('Para trabajar por tu cuenta y dar tus primeros pasos.')}
                </p>
                <p className="landing-plan-price">
                  <strong>{money(0)}</strong>
                  <span>/{t('mes')}</span>
                </p>
                <Link
                  to="/register"
                  search={{ plan: 'free' }}
                  className="landing-button landing-button-outline"
                >
                  {t('Empezar gratis')}
                  <ArrowRight size={18} />
                </Link>
                <ul>
                  {FREE_FEATURES.map((item) => (
                    <li key={item}>
                      <Check size={17} />
                      {t(item)}
                    </li>
                  ))}
                </ul>
              </article>
              <article className="landing-plan landing-plan-pro" data-plan="pro">
                <div className="landing-plan-name">
                  <h3>Korttes Pro</h3>
                  <span>{t('Sin límites de citas')}</span>
                </div>
                <p className="landing-plan-description">
                  {t('Para una agenda con más actividad o un negocio con equipo.')}
                </p>
                <p className="landing-plan-price">
                  <strong>{money(PRO_PRICE_CENTS)}</strong>
                  <span>/{t('mes')}</span>
                </p>
                <Link
                  to="/register"
                  search={{ plan: 'pro' }}
                  className="landing-button landing-button-lime"
                >
                  {t('Crear cuenta y descubrir Pro')}
                  <ArrowRight size={18} />
                </Link>
                <ul>
                  {PRO_FEATURES.map((item) => (
                    <li key={item}>
                      <Check size={17} />
                      {t(item)}
                    </li>
                  ))}
                </ul>
              </article>
            </div>
            <p className="landing-price-note">
              {t(
                'Sin comisiones por reserva. Pro se renueva cada mes y puedes cancelar cuando quieras. Empieza Gratis y activa Pro desde tu panel.',
              )}
            </p>
            <details className="landing-limit-details">
              <summary>
                {t('¿Cómo funciona el límite de Gratis?')}
                <ChevronDown size={18} />
              </summary>
              <p>{t(FAQS[1].a)}</p>
            </details>
          </section>

          <section id="preguntas" className="landing-faq-section landing-section landing-shell">
            <div>
              <h2>
                {t('Antes de empezar,')}
                <br />
                {t('todo claro.')}
              </h2>
              <p>{t('¿Te queda alguna duda? Hablamos contigo, de persona a persona.')}</p>
              <a
                href="https://wa.me/34711516564"
                target="_blank"
                rel="noopener noreferrer"
                className="landing-text-link"
              >
                {t('Escríbenos por WhatsApp')}
                <ArrowRight size={17} />
              </a>
            </div>
            <div className="landing-faq-list">
              {FAQS.map(({ q, a }) => (
                <details key={q}>
                  <summary>
                    {t(q)}
                    <Plus size={19} />
                  </summary>
                  <p>{t(a)}</p>
                </details>
              ))}
            </div>
          </section>
          <section id="open-source" className="landing-section landing-shell">
            <div className="landing-open-source">
              <div>
                <p className="landing-open-eyebrow">
                  <FaGithub size={16} />
                  {t('Open source')}
                </p>
                <h2>{t('El código también es tuyo.')}</h2>
                <p>
                  {t(
                    'Korttes es Apache-2.0. Puedes usar la nube o autoalojarlo en tu propio servidor. Si te sirve, danos una estrella.',
                  )}
                </p>
                <div className="landing-open-actions">
                  <a
                    className="landing-button landing-button-dark"
                    href={GITHUB_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <FaGithub size={18} />
                    {t('Ver en GitHub')}
                  </a>
                  <a
                    className="landing-text-link"
                    href={SELF_HOST_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {t('Cómo autoalojarlo')}
                    <ArrowRight size={16} />
                  </a>
                </div>
              </div>
              <div className="landing-open-points">
                {[
                  'Licencia Apache-2.0',
                  'Autoalojable con Docker',
                  'Sin comisiones por reserva',
                  'Hecho con React, Hono y Supabase',
                ].map((point) => (
                  <div key={point}>
                    <Check size={16} />
                    <span>{t(point)}</span>
                  </div>
                ))}
              </div>
            </div>
          </section>
          <section className="landing-final-section">
            <div className="landing-shell">
              <img src="/favicon.svg" width="64" height="64" alt="" />
              <h2>
                {t('Tu próxima cita')}
                <br />
                {t('empieza aquí.')}
              </h2>
              <p>{t('Pon orden hoy. Empieza gratis y haz sitio a lo que viene.')}</p>
              <Link to="/register" className="landing-button landing-button-dark">
                {t('Crear mi agenda gratis')}
                <ArrowRight size={18} />
              </Link>
            </div>
          </section>
        </main>

        <footer className="landing-footer landing-shell">
          <div className="landing-footer-top">
            <div>
              <Brand t={t} />
              <p>{t('Reservas online para peluquerías, barberías y centros de estética.')}</p>
              <LangToggle />
            </div>
            <nav aria-label={t('Acceso')}>
              <h3>{t('La app')}</h3>
              <Link to="/acceso">{t('Elegir perfil')}</Link>
              <Link to="/login">{t('Entrar')}</Link>
              <Link to="/cliente">{t('Clientes')}</Link>
              <Link to="/trabajador">{t('Trabajadores')}</Link>
              <button type="button" onClick={openInstallGuide}>
                {t('Instalar la app')}
              </button>
            </nav>
            <nav aria-label={t('Contacto')}>
              <h3>{t('Hablemos')}</h3>
              <a
                href="https://www.instagram.com/korttes.app/"
                target="_blank"
                rel="noopener noreferrer"
              >
                Instagram
              </a>
              <a href="https://wa.me/34711516564" target="_blank" rel="noopener noreferrer">
                WhatsApp
              </a>
              <a href="mailto:contacto@korttes.com">contacto@korttes.com</a>
            </nav>
            <nav aria-label={t('Legal')}>
              <h3>{t('Legal')}</h3>
              {[
                ['privacidad', 'Política de privacidad'],
                ['terminos', 'Términos y condiciones'],
                ['cookies', 'Política de cookies'],
                ['aviso-legal', 'Aviso legal'],
              ].map(([doc, label]) => (
                <Link key={doc} to="/legal/$doc" params={{ doc: doc ?? '' }}>
                  {t(label ?? '')}
                </Link>
              ))}
            </nav>
            <nav aria-label={t('Open source')}>
              <h3>{t('Open source')}</h3>
              <a href={GITHUB_URL} target="_blank" rel="noopener noreferrer">
                GitHub
              </a>
              <a href={LICENSE_URL} target="_blank" rel="noopener noreferrer">
                {t('Licencia Apache-2.0')}
              </a>
              <a href={SELF_HOST_URL} target="_blank" rel="noopener noreferrer">
                {t('Autoalojar')}
              </a>
            </nav>
          </div>
          <div className="landing-footer-bottom">
            <span>© {new Date().getFullYear()} Korttes</span>
            <span>{t('Hecho para que tu agenda trabaje contigo.')}</span>
          </div>
        </footer>
      </div>
    </MotionConfig>
  );
}
