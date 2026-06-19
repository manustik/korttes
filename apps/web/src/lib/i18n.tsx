import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from 'react';

/**
 * Lightweight CA/ES i18n. Catalan is the source language (keys = Catalan
 * text); the ES dictionary translates them. A key without a translation
 * falls back to Catalan.
 */

export type Lang = 'ca' | 'es';

const ES: Record<string, string> = {
  // splash (bold & modern hero)
  RESERVA: 'RESERVA',
  EN: 'EN',
  SEGONS: 'SEGUNDOS',
  'La teva propera cita al barber, sense trucades ni esperes.':
    'Tu próxima cita en la barbería, sin llamadas ni esperas.',
  Entra: 'Entrar',
  'Crea el teu compte': 'Crea tu cuenta',
  // auth
  'Correu electrònic': 'Correo electrónico',
  Contrasenya: 'Contraseña',
  'Entrant…': 'Entrando…',
  'Encara no tens compte?': '¿Aún no tienes cuenta?',
  "Registra't": 'Regístrate',
  'Ja tens compte?': '¿Ya tienes cuenta?',
  'Revisa el teu correu': 'Revisa tu correo',
  'Crea el compte': 'Crear la cuenta',
  'Creant…': 'Creando…',
  'Accedeix al teu panell': 'Accede a tu panel',
  'Comença a rebre reserves en cinc minuts': 'Empieza a recibir reservas en cinco minutos',
  // onboarding
  'La teva perruqueria': 'Tu peluquería',
  'Nom de la perruqueria': 'Nombre de la peluquería',
  Adreça: 'Dirección',
  Telèfon: 'Teléfono',
  'Enllaç públic': 'Enlace público',
  'Els teus clients reservaran aquí': 'Tus clientes reservarán aquí',
  'Horari setmanal': 'Horario semanal',
  Tancat: 'Cerrado',
  Obre: 'Abre',
  Tanca: 'Cierra',
  Descans: 'Descanso',
  'Sense descans': 'Sin descanso',
  'Equip i serveis': 'Equipo y servicios',
  'Primer perruquer/a': 'Primer peluquero/a',
  'Primer servei': 'Primer servicio',
  'Durada (min)': 'Duración (min)',
  'Preu (€)': 'Precio (€)',
  Següent: 'Siguiente',
  Enrere: 'Atrás',
  'Acaba la configuració': 'Terminar la configuración',
  'Configurant…': 'Configurando…',
  'Aquest enllaç ja està agafat': 'Este enlace ya está cogido',
  // panel
  Agenda: 'Agenda',
  Ajustos: 'Ajustes',
  Avui: 'Hoy',
  'Sense cites aquest dia': 'Sin citas este día',
  Tots: 'Todos',
  'Cancel·la la cita': 'Cancelar la cita',
  Cancel·lada: 'Cancelada',
  Perfil: 'Perfil',
  Horari: 'Horario',
  Equip: 'Equipo',
  Serveis: 'Servicios',
  Desa: 'Guardar',
  'Desant…': 'Guardando…',
  'Canvis desats': 'Cambios guardados',
  "Copia l'enllaç": 'Copiar el enlace',
  'Enllaç copiat': 'Enlace copiado',
  Afegeix: 'Añadir',
  Nom: 'Nombre',
  Actiu: 'Activo',
  Inactiu: 'Inactivo',
  Elimina: 'Eliminar',
  'Tanca la sessió': 'Cerrar sesión',
  'Comparteix aquest enllaç amb els teus clients': 'Comparte este enlace con tus clientes',
  'Encara no tens cap servei': 'Aún no tienes ningún servicio',
  'Encara no tens equip': 'Aún no tienes equipo',
  'No s’ha pogut desar': 'No se ha podido guardar',
  // booking wizard
  'Tria un servei': 'Elige un servicio',
  'Amb qui?': '¿Con quién?',
  Qualsevol: 'Cualquiera',
  'Tria dia i hora': 'Elige día y hora',
  'Les teves dades': 'Tus datos',
  'Correu (opcional)': 'Correo (opcional)',
  'Hi enviarem la confirmació i un recordatori': 'Te enviaremos la confirmación y un recordatorio',
  'Hi enviarem un SMS amb l’enllaç per gestionar la cita':
    'Te enviaremos un SMS con el enlace para gestionar la cita',
  'Confirma la reserva': 'Confirmar la reserva',
  'Reservant…': 'Reservando…',
  'No hi ha hores disponibles': 'No hay horas disponibles',
  'Reserva confirmada!': '¡Reserva confirmada!',
  'Guarda aquest enllaç per veure o cancel·lar la teva cita':
    'Guarda este enlace para ver o cancelar tu cita',
  'Aquesta hora ja no està disponible': 'Esta hora ya no está disponible',
  Reserva: 'Reserva',
  amb: 'con',
  // manage booking
  'La teva cita': 'Tu cita',
  'Cancel·la la reserva': 'Cancelar la reserva',
  'Segur que vols cancel·lar la cita?': '¿Seguro que quieres cancelar la cita?',
  'Sí, cancel·la': 'Sí, cancelar',
  'No, torna': 'No, volver',
  'Aquesta cita ja ha passat': 'Esta cita ya ha pasado',
  'Cita cancel·lada': 'Cita cancelada',
  'No hem trobat aquesta reserva': 'No hemos encontrado esta reserva',
  'Reserva una altra hora': 'Reserva otra hora',
  o: 'o',
  // activate / paywall
  'Activa el teu compte': 'Activa tu cuenta',
  'Reactiva la subscripció': 'Reactiva la suscripción',
  'Un últim pas: activa la subscripció per començar a rebre reserves.':
    'Un último paso: activa la suscripción para empezar a recibir reservas.',
  'Sense permanència. Cancel·la quan vulguis.': 'Sin permanencia. Cancela cuando quieras.',
  'Reserves online il·limitades': 'Reservas online ilimitadas',
  'Peluquers i serveis il·limitats': 'Peluqueros y servicios ilimitados',
  'Agenda i recordatoris per SMS': 'Agenda y recordatorios por SMS',
  'El teu enllaç públic per reservar': 'Tu enlace público para reservar',
  Pagar: 'Pagar',
  'Subscripció activada!': '¡Suscripción activada!',
  // billing / subscription
  Subscripció: 'Suscripción',
  '/mes': '/mes',
  'Peluqueros i reserves il·limitats, recordatoris inclosos':
    'Peluqueros y reservas ilimitados, recordatorios incluidos',
  Activa: 'Activa',
  'Pagament pendent': 'Pago pendiente',
  'Sense subscripció': 'Sin suscripción',
  'Subscriu-te': 'Suscríbete',
  'Actualitza el pagament': 'Actualizar el pago',
  'Cancel·la la subscripció': 'Cancelar la suscripción',
  'Segur que vols cancel·lar la subscripció?': '¿Seguro que quieres cancelar la suscripción?',
  'Subscripció cancel·lada': 'Suscripción cancelada',
  'Pròxim cobrament': 'Próximo cobro',
  'Accés fins al': 'Acceso hasta el',
  'Pagament rebut, activant la subscripció…': 'Pago recibido, activando la suscripción…',
  'El pagament no s’ha completat': 'El pago no se ha completado',
  'No s’ha pogut iniciar el pagament': 'No se ha podido iniciar el pago',
  'Els pagaments encara no estan configurats': 'Los pagos aún no están configurados',
  'Redirigint…': 'Redirigiendo…',
  // customer accounts
  'Les meves cites': 'Mis citas',
  'Encara no tens cap cita': 'Aún no tienes ninguna cita',
  Properes: 'Próximas',
  Anteriors: 'Anteriores',
  'Guarda les teves cites': 'Guarda tus citas',
  'Amb un compte veuràs i gestionaràs totes les teves reserves':
    'Con una cuenta verás y gestionarás todas tus reservas',
  'Continua amb Google': 'Continuar con Google',
  // misc
  'Carregant…': 'Cargando…',
  'Hi ha hagut un error': 'Ha habido un error',
  'Torna-ho a provar': 'Vuelve a intentarlo',
  min: 'min',
};

const DICTS: Record<Lang, Record<string, string>> = { ca: {}, es: ES };
const STORAGE_KEY = 'korttes.lang';

let currentLang: Lang = 'ca';

/** Date locale matching the current UI language. */
export function currentLocale(): string {
  return currentLang === 'es' ? 'es-AD' : 'ca-AD';
}

/** Hook-free translate for places where useI18n is not in scope. */
export function tx(key: string): string {
  return DICTS[currentLang][key] ?? key;
}

type I18nCtx = { lang: Lang; setLang: (l: Lang) => void; t: (key: string) => string };
const Ctx = createContext<I18nCtx>({ lang: 'ca', setLang: () => {}, t: (k) => k });

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>('ca');

  useEffect(() => {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === 'es' || saved === 'ca') {
      currentLang = saved;
      setLangState(saved);
      document.documentElement.lang = saved;
    }
  }, []);

  const setLang = useCallback((l: Lang) => {
    currentLang = l;
    setLangState(l);
    window.localStorage.setItem(STORAGE_KEY, l);
    document.documentElement.lang = l;
  }, []);

  const t = useCallback((key: string) => DICTS[lang][key] ?? key, [lang]);

  return <Ctx.Provider value={{ lang, setLang, t }}>{children}</Ctx.Provider>;
}

export function useI18n(): I18nCtx {
  return useContext(Ctx);
}
