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
  'AGENDA PER A BARBERS': 'AGENDA PARA BARBERÍAS',
  'LA TEVA': 'TU',
  'AGENDA,': 'AGENDA,',
  'SEMPRE PLENA': 'SIEMPRE LLENA',
  'Reserves online 24/7 i recordatoris automàtics. Sense comissions.':
    'Reservas online 24/7 y recordatorios automáticos. Sin comisiones.',
  'La teva propera cita al barber, sense trucades ni esperes.':
    'Tu próxima cita en la barbería, sin llamadas ni esperas.',
  // entry chooser
  'Reserves online': 'Reservas online',
  'per a perruqueries': 'para peluquerías',
  'Com vols començar?': '¿Cómo quieres empezar?',
  'Per al teu negoci': 'Para tu negocio',
  'Vull reservar': 'Quiero reservar',
  // client entry screen
  'Reserva a la teva perruqueria en 30 segons': 'Reserva en tu peluquería en 30 segundos',
  'Sense trucades ni esperes.': 'Sin llamadas ni esperas.',
  'Per reservar, obre l’enllaç o escaneja el QR de la teva perruqueria.':
    'Para reservar, abre el enlace o escanea el QR de tu peluquería.',
  'No tens l’enllaç? Demana’l a la teva perruqueria.':
    '¿No tienes el enlace? Pídeselo a tu peluquería.',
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
  'Tall de cabell': 'Corte de pelo',
  Següent: 'Siguiente',
  Enrere: 'Atrás',
  'Acaba la configuració': 'Terminar la configuración',
  'Configurant…': 'Configurando…',
  'Aquest enllaç ja està agafat': 'Este enlace ya está cogido',
  // panel
  Agenda: 'Agenda',
  Ajustos: 'Ajustes',
  Avui: 'Hoy',
  Dia: 'Día',
  Mes: 'Mes',
  // stats / resumen
  Resum: 'Resumen',
  Cites: 'Citas',
  'Tiquet mitjà': 'Ticket medio',
  'Aquesta setmana': 'Esta semana',
  Agendades: 'Agendadas',
  Realitzades: 'Realizadas',
  'Últims 30 dies': 'Últimos 30 días',
  Cancel·lacions: 'Cancelaciones',
  Absències: 'Ausencias',
  '% absències': '% ausencias',
  'Evolució mensual': 'Evolución mensual',
  'Rendiment per empleat': 'Rendimiento por empleado',
  Empleat: 'Empleado',
  Totals: 'Totales',
  'Aquest any': 'Este año',
  Històric: 'Histórico',
  Facturació: 'Facturación',
  'Hores punta': 'Horas punta',
  'Clients recurrents': 'Clientes recurrentes',
  'Clients nous': 'Clientes nuevos',
  // protection (anti-abuse)
  Protecció: 'Protección',
  'Màxim d’absències': 'Máximo de ausencias',
  'Després d’aquestes absències, el client no podrà reservar online.':
    'Después de estas ausencias, el cliente no podrá reservar online.',
  'Sense límit': 'Sin límite',
  'Màxim de cites actives': 'Máximo de citas activas',
  'Cites pròximes que un client pot tenir alhora.':
    'Citas próximas que un cliente puede tener a la vez.',
  'Permetre reserves el mateix dia': 'Permitir reservas el mismo día',
  'Missatge per a clients sancionats': 'Mensaje para clientes sancionados',
  Opcional: 'Opcional',
  'Clients bloquejats': 'Clientes bloqueados',
  'Cap client bloquejat': 'Ningún cliente bloqueado',
  Desbloqueja: 'Desbloquear',
  'Ja tens el màxim de cites reservades': 'Ya tienes el máximo de citas reservadas',
  'Aquest saló no permet reservar per avui': 'Este salón no permite reservar para hoy',
  'No pots reservar en línia en aquest saló': 'No puedes reservar online en este salón',
  // clients / CRM
  Clients: 'Clientes',
  'Cerca per nom o telèfon': 'Buscar por nombre o teléfono',
  'Encara no tens clients': 'Aún no tienes clientes',
  Bloquejat: 'Bloqueado',
  'Total gastat': 'Total gastado',
  Notes: 'Notas',
  Bloqueja: 'Bloquear',
  Historial: 'Historial',
  'Cap cita': 'Sin citas',
  // worker (third role)
  'Soc treballador': 'Soy trabajador',
  'Accedeix com a treballador': 'Accede como trabajador',
  'Crea el teu compte de treballador': 'Crea tu cuenta de trabajador',
  'El meu codi': 'Mi código',
  'Comparteix aquest codi perquè un saló t’afegeixi':
    'Comparte este código para que un salón te añada',
  'Els meus salons': 'Mis salones',
  'Encara no estàs en cap saló': 'Aún no estás en ningún salón',
  'Codi d’invitació': 'Código de invitación',
  'Uneix-te': 'Unirme',
  'T’has unit a': 'Te has unido a',
  'La meva agenda': 'Mi agenda',
  'El meu perfil': 'Mi perfil',
  Copiat: 'Copiado',
  'Codi del treballador (UID)': 'Código del trabajador (UID)',
  'Enllaç d’invitació': 'Enlace de invitación',
  'Envia’l a un treballador perquè s’uneixi al teu equip.':
    'Envíaselo a un trabajador para que se una a tu equipo.',
  Copia: 'Copiar',
  'Afegit a l’equip': 'Añadido al equipo',
  'UID no trobat': 'UID no encontrado',
  'Ja és al teu equip': 'Ya está en tu equipo',
  // closures / festivos
  Festius: 'Festivos',
  'Cap dia festiu': 'Sin días festivos',
  'Si no defineixes res, segueix l’horari del saló.':
    'Si no defines nada, sigue el horario del salón.',
  'Sense cites aquest dia': 'Sin citas este día',
  Tots: 'Todos',
  'Cancel·la la cita': 'Cancelar la cita',
  Cancel·lada: 'Cancelada',
  Absència: 'Ausencia',
  'No s’ha presentat': 'No se presentó',
  Desfés: 'Deshacer',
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
  'Inicia sessió per confirmar': 'Inicia sesión para confirmar',
  'Per reservar necessites un compte. És ràpid amb Google.':
    'Para reservar necesitas una cuenta. Es rápido con Google.',
  'o entra amb correu': 'o entra con email',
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
  'Les meves reserves': 'Mis reservas',
  'Accedeix a les teves reserves': 'Accede a tus reservas',
  'Guarda i gestiona les teves cites': 'Guarda y gestiona tus citas',
  'Ja has reservat abans?': '¿Ya has reservado antes?',
  'Encara no tens cap cita': 'Aún no tienes ninguna cita',
  Properes: 'Próximas',
  Anteriors: 'Anteriores',
  'Guarda les teves cites': 'Guarda tus citas',
  'Amb un compte veuràs i gestionaràs totes les teves reserves':
    'Con una cuenta verás y gestionarás todas tus reservas',
  'Continua amb Google': 'Continuar con Google',
  // discount code
  'Codi de descompte': 'Código de descuento',
  Aplicar: 'Aplicar',
  'Codi aplicat': 'Código aplicado',
  'Codi no vàlid': 'Código no válido',
  mesos: 'meses',
  'per sempre': 'para siempre',
  // pwa install
  'Instal·la korttes': 'Instala korttes',
  'Reserva més ràpid des de la teva pantalla d’inici':
    'Reserva más rápido desde tu pantalla de inicio',
  Instal·la: 'Instalar',
  'Ara no': 'Ahora no',
  'Instal·la-la al teu iPhone': 'Instálala en tu iPhone',
  Prem: 'Pulsa',
  'i tria «Afegeix a la pantalla d’inici»': 'y elige «Añadir a pantalla de inicio»',
  'Obre korttes a Safari per instal·lar-la': 'Abre korttes en Safari para instalarla',
  'i tria «Obre a Safari»': 'y elige «Abrir en Safari»',
  Entesos: 'Entendido',
  // misc
  'Carregant…': 'Cargando…',
  'Hi ha hagut un error': 'Ha habido un error',
  'Torna-ho a provar': 'Vuelve a intentarlo',
  min: 'min',
};

/**
 * Module-level dictionaries and current-language state. This file has NO React
 * exports (no component, no hook), so editing it never breaks Fast Refresh —
 * the Provider/hook live in i18n.tsx and keep `currentLang` in sync through the
 * setter below.
 */
export const DICTS: Record<Lang, Record<string, string>> = { ca: {}, es: ES };
export const STORAGE_KEY = 'korttes.lang';

let currentLang: Lang = 'es';

/** Sync the module-level language used by the hook-free helpers below. */
export function setCurrentLang(l: Lang): void {
  currentLang = l;
}

/** Date locale matching the current UI language. */
export function currentLocale(): string {
  return currentLang === 'es' ? 'es-AD' : 'ca-AD';
}

/** Hook-free translate for places where useI18n is not in scope. */
export function tx(key: string): string {
  return DICTS[currentLang][key] ?? key;
}
