/**
 * Lightweight CA/ES i18n. Spanish is the source language (keys = Spanish text); the CA dictionary
 * translates them. A key without a translation falls back to Spanish.
 */

import { LANDING_CA } from './landing-translations';

export type Lang = 'ca' | 'es';

const ES: Record<string, string> = {};

/** Catalan translations, keyed by the Spanish source string. */
const CA: Record<string, string> = {
  ...LANDING_CA,
  'Elige cómo empezar': 'Tria com començar',
  'Solicitar un nuevo enlace': 'Demanar un nou enllaç',
  'Elige Gratis o Pro al registrarte con Google o correo y configura el negocio. Gratis abre el panel sin tarjeta; si eliges Pro, confirma después la suscripción en Stripe o continúa con Gratis.':
    'Tria Gratis o Pro en registrar-te amb Google o correu i configura el negoci. Gratis obre el panell sense targeta; si tries Pro, confirma després la subscripció a Stripe o continua amb Gratis.',
  'Este enlace no está disponible. Elige otro nombre para el enlace.':
    'Aquest enllaç no està disponible. Tria un altre nom per a l’enllaç.',
  'Activa al menos un día y revisa que las horas de apertura, cierre y descanso estén en orden.':
    'Activa almenys un dia i comprova que les hores d’obertura, tancament i descans estiguin en ordre.',
  'Revisa tu correo para confirmar la cuenta y continuar.':
    'Revisa el correu per confirmar el compte i continuar.',
  '1 profesional': '1 professional',
  'citas al mes': 'cites al mes',
  'Sin tarjeta': 'Sense targeta',
  'Citas ilimitadas, equipo y herramientas avanzadas.':
    'Cites il·limitades, equip i eines avançades.',
  'Sin límite de tiempo. Puedes pasar a Pro cuando quieras.':
    'Sense límit de temps. Pots passar a Pro quan vulguis.',
  'Primero configura tu negocio. Después podrás aplicar un código y confirmar la suscripción en Stripe. No se cobrará nada al registrarte.':
    'Primer configura el negoci. Després podràs aplicar un codi i confirmar la subscripció a Stripe. No es cobrarà res en registrar-te.',
  'Revisa tu correo para confirmar la cuenta. Al volver conservaremos el plan que has elegido.':
    'Revisa el correu per confirmar el compte. En tornar conservarem el pla que has triat.',
  'No se ha podido continuar. Comprueba tu conexión y vuelve a intentarlo.':
    'No s’ha pogut continuar. Comprova la connexió i torna-ho a provar.',
  'Continúa para configurar tu negocio y descubrir Pro.':
    'Continua per configurar el negoci i descobrir Pro.',
  'Continúa para empezar con Gratis, sin tarjeta.':
    'Continua per començar amb Gratis, sense targeta.',
  'No se ha podido completar la configuración. Comprueba tu conexión y vuelve a intentarlo.':
    'No s’ha pogut completar la configuració. Comprova la connexió i torna-ho a provar.',
  'CRM, fidelización y estadísticas avanzadas': 'CRM, fidelització i estadístiques avançades',
  'Estamos confirmando tu suscripción. Pro se activará cuando Stripe confirme el pago. Puedes seguir usando Gratis mientras tanto.':
    'Estem confirmant la subscripció. Pro s’activarà quan Stripe confirmi el pagament. Mentrestant pots continuar utilitzant Gratis.',
  'Precio promocional durante': 'Preu promocional durant',
  Después: 'Després',
  'Renovación automática. Se solicitará una tarjeta, incluso si el primer mes es gratis.':
    'Renovació automàtica. Es demanarà una targeta, encara que el primer mes sigui gratis.',
  'Renovación mensual automática. Confirma el precio y las condiciones en Stripe antes de suscribirte.':
    'Renovació mensual automàtica. Confirma el preu i les condicions a Stripe abans de subscriure’t.',
  'Continuar con Stripe': 'Continuar amb Stripe',
  'Editar cliente': 'Editar client',
  Gratis: 'Gratis',
  citas: 'cites',
  'Uso del plan Gratis': 'Ús del pla Gratis',
  'Citas del mes': 'Cites del mes',
  'Pasar a Pro': 'Passar a Pro',
  'Descubrir Korttes Pro': 'Descobrir Korttes Pro',
  'Pasa a Korttes Pro': 'Passa a Korttes Pro',
  'Continuar con Gratis': 'Continuar amb Gratis',
  'Tu cuenta está suspendida. Contacta con soporte.':
    'El teu compte està suspès. Contacta amb suport.',
  'Has alcanzado el límite de este mes. Puedes gestionar tus citas existentes o pasar a Pro para crear más.':
    'Has arribat al límit d’aquest mes. Pots gestionar les cites existents o passar a Pro per crear-ne més.',
  'Te estás acercando a las 30 citas de este mes. Pro no tiene límite de citas.':
    'T’acostes a les 30 cites d’aquest mes. Pro no té límit de cites.',
  'Una herramienta de Korttes Pro': 'Una eina de Korttes Pro',
  'Haz crecer tu negocio con Pro': 'Fes créixer el teu negoci amb Pro',
  'Equipo, citas ilimitadas, CRM completo, estadísticas avanzadas y fidelización por 16,99 €/mes.':
    'Equip, cites il·limitades, CRM complet, estadístiques avançades i fidelització per 16,99 €/mes.',
  'Tu plan Gratis sigue disponible. No perderás tus datos al cambiar de plan.':
    'El teu pla Gratis continua disponible. No perdràs les dades en canviar de pla.',
  'No se han podido cargar los datos. Comprueba tu conexión y vuelve a intentarlo.':
    'No s’han pogut carregar les dades. Comprova la connexió i torna-ho a provar.',
  'Resultados del mes actual. Los informes de ingresos, equipo y evolución están disponibles en Pro.':
    'Resultats del mes actual. Els informes d’ingressos, equip i evolució estan disponibles a Pro.',
  'Sin datos de contacto': 'Sense dades de contacte',
  'Todavía no hay clientes. Se añadirán al crear reservas o puedes añadirlos aquí.':
    'Encara no hi ha clients. S’afegiran en crear reserves o els pots afegir aquí.',
  'Sin citas todavía': 'Encara sense cites',
  'Mensaje para clientes bloqueados': 'Missatge per als clients bloquejats',
  'Las reglas de confirmación, restricciones personalizadas y controles avanzados están disponibles en Pro.':
    'Les regles de confirmació, restriccions personalitzades i controls avançats estan disponibles a Pro.',
  'Gratis incluye un profesional para nuevas reservas. Tu equipo y sus citas anteriores se conservan al cambiar de plan.':
    'Gratis inclou un professional per a noves reserves. L’equip i les cites anteriors es conserven en canviar de pla.',
  'Profesional disponible para reservar': 'Professional disponible per reservar',
  'Nombre del profesional': 'Nom del professional',
  'Horario del profesional': 'Horari del professional',
  'Has alcanzado las 30 citas de ese mes en Gratis. Cancela una cita que no vaya a realizarse o pasa a Pro para crear más.':
    'Has arribat a les 30 cites d’aquest mes a Gratis. Cancel·la una cita que no es farà o passa a Pro per crear-ne més.',
  'Gratis permite reservar con un profesional. Elige el profesional de tu plan en Ajustes o pasa a Pro para usar todo el equipo.':
    'Gratis permet reservar amb un professional. Tria el professional del pla a Ajustos o passa a Pro per utilitzar tot l’equip.',
  'Esta función está incluida en Korttes Pro. Tu plan Gratis y tus citas existentes siguen disponibles.':
    'Aquesta funció està inclosa a Korttes Pro. El pla Gratis i les cites existents continuen disponibles.',
  'Este negocio ha alcanzado su límite de reservas para este mes. Prueba otra fecha o contacta con el establecimiento.':
    'Aquest negoci ha arribat al límit de reserves d’aquest mes. Prova una altra data o contacta amb l’establiment.',
  'Prueba otra fecha o contacta con el establecimiento.':
    'Prova una altra data o contacta amb l’establiment.',
  'Este profesional no está disponible para nuevas reservas. Actualiza y elige otro.':
    'Aquest professional no està disponible per a noves reserves. Actualitza i tria’n un altre.',
  'Renovación cancelada. Después volverás a Gratis.':
    'Renovació cancel·lada. Després tornaràs a Gratis.',
  'Korttes Pro: equipo y citas ilimitadas, herramientas avanzadas incluidas.':
    'Korttes Pro: equip i cites il·limitades, eines avançades incloses.',
  'Gratis: 1 profesional, 30 citas al mes y sin tarjeta.':
    'Gratis: 1 professional, 30 cites al mes i sense targeta.',
  'Al terminar el periodo volverás a Gratis: 1 profesional y 30 citas al mes. Conservaremos tus datos y citas existentes.':
    'En acabar el període tornaràs a Gratis: 1 professional i 30 cites al mes. Conservarem les dades i les cites existents.',
  'Si vuelves a Gratis, podrás elegir el profesional disponible para nuevas reservas en Ajustes → Equipo.':
    'Si tornes a Gratis, podràs triar el professional disponible per a noves reserves a Ajustos → Equip.',
  'Gratis para empezar. Pro para crecer.': 'Gratis per començar. Pro per créixer.',
  'Tu agenda, a tu ritmo.': 'La teva agenda, al teu ritme.',
  'Empieza sin tarjeta. Cuando necesites más citas o un equipo, pasa a Pro. Sin comisiones ni permanencia.':
    'Comença sense targeta. Quan necessitis més cites o un equip, passa a Pro. Sense comissions ni permanència.',
  '1 profesional y 30 citas al mes': '1 professional i 30 cites al mes',
  'Agenda, reservas online y manuales': 'Agenda, reserves en línia i manuals',
  'Servicios personalizados, enlace y QR': 'Serveis personalitzats, enllaç i QR',
  'Clientes e historial básico': 'Clients i historial bàsic',
  'Avisos Push y protección básica': 'Avisos Push i protecció bàsica',
  'Sin tarjeta y sin caducidad': 'Sense targeta i sense caducitat',
  'Empezar gratis': 'Començar gratis',
  'CRM completo y estadísticas avanzadas': 'CRM complet i estadístiques avançades',
  'Fidelización y lista de espera': 'Fidelització i llista d’espera',
  '¿Qué incluye el plan Gratis?': 'Què inclou el pla Gratis?',
  '¿Qué pasa al llegar a las 30 citas?': 'Què passa en arribar a les 30 cites?',
  'Sí, con Korttes Pro. Gratis incluye un profesional; Pro permite añadir tu equipo, configurar sus horarios y asignar servicios. Cada trabajador puede acceder con su propia cuenta gratuita.':
    'Sí, amb Korttes Pro. Gratis inclou un professional; Pro permet afegir l’equip, configurar horaris i assignar serveis. Cada treballador pot accedir amb el seu compte gratuït.',
  'No. Gratis incluye 30 citas al mes y Pro cuesta 16,99 € al mes con citas ilimitadas. Ningún plan cobra comisiones por reserva.':
    'No. Gratis inclou 30 cites al mes i Pro costa 16,99 € al mes amb cites il·limitades. Cap pla cobra comissions per reserva.',
  'Sí. No hay permanencia. Al cancelar Pro conservas el acceso hasta el final del periodo pagado y después vuelves a Gratis, sin perder tus datos ni tus citas existentes.':
    'Sí. No hi ha permanència. En cancel·lar Pro conserves l’accés fins al final del període pagat i després tornes a Gratis, sense perdre les dades ni les cites existents.',
  'Un profesional, 30 citas por mes natural, agenda, reservas online y manuales, servicios personalizados, enlace y QR, ficha básica de clientes y avisos Push. No necesitas tarjeta. Las citas canceladas no consumen el límite.':
    'Un professional, 30 cites per mes natural, agenda, reserves en línia i manuals, serveis personalitzats, enllaç i QR, fitxa bàsica de clients i avisos Push. No necessites targeta. Les cites cancel·lades no consumeixen el límit.',
  'Puedes seguir gestionando tus citas y clientes. Para crear más citas en ese mes puedes pasar a Pro; el cupo de Gratis se renueva cada mes. Las citas se cuentan en el mes en que se realizan, no en el que se crean.':
    'Pots continuar gestionant cites i clients. Per crear més cites aquest mes pots passar a Pro; la quota de Gratis es renova cada mes. Les cites es compten en el mes en què es fan, no en el que es creen.',
  'Agenda y reservas online para peluquerías y barberías. Empieza gratis con 1 profesional y 30 citas al mes. Pro por 16,99 €/mes, sin comisiones.':
    'Agenda i reserves en línia per a perruqueries i barberies. Comença gratis amb 1 professional i 30 cites al mes. Pro per 16,99 €/mes, sense comissions.',
  'Empieza Gratis: 1 profesional y 30 citas al mes, sin tarjeta. Pro por 16,99 €/mes, con equipo y herramientas avanzadas, sin comisión por cita.':
    'Comença Gratis: 1 professional i 30 cites al mes, sense targeta. Pro per 16,99 €/mes, amb equip i eines avançades, sense comissió per cita.',
  'La franja ya no admite la cita completa. Puede coincidir con otra reserva, un bloqueo, un descanso o el cierre. Actualiza la agenda y elige otro hueco.':
    'La franja ja no admet la cita completa. Pot coincidir amb una altra reserva, un bloqueig, un descans o el tancament. Actualitza l’agenda i tria un altre espai.',
  'Hoy no queda un hueco continuo suficiente para este servicio y sus extras con ese profesional. Prueba otro profesional, un servicio más corto u otro día.':
    'Avui no queda un espai continu suficient per a aquest servei i els extres amb aquest professional. Prova un altre professional, un servei més curt o un altre dia.',
  'Ningún profesional puede realizar todos los servicios del combo. Revisa la asignación de profesionales en Servicios.':
    'Cap professional pot fer tots els serveis del combo. Revisa l’assignació de professionals a Serveis.',
  'Este profesional no tiene asignado el servicio o alguno de los componentes del combo. Elige otro profesional o revisa Servicios.':
    'Aquest professional no té assignat el servei o algun component del combo. Tria un altre professional o revisa Serveis.',
  'La fecha seleccionada ya ha pasado. Elige hoy o una fecha futura.':
    'La data seleccionada ja ha passat. Tria avui o una data futura.',
  'Una variante o extra ya no está disponible. Vuelve a seleccionar el servicio y sus opciones.':
    'Una variant o extra ja no està disponible. Torna a seleccionar el servei i les opcions.',
  'Solo puedes elegir una variante del servicio. Revisa las opciones seleccionadas.':
    'Només pots triar una variant del servei. Revisa les opcions seleccionades.',
  'El combo está incompleto: necesita al menos dos servicios. Corrígelo en Servicios.':
    'El combo està incomplet: necessita almenys dos serveis. Corregeix-lo a Serveis.',
  'Uno de los servicios del combo ya no está disponible. Revisa el combo en Servicios.':
    'Un dels serveis del combo ja no està disponible. Revisa el combo a Serveis.',
  'La duración total del servicio no es válida. Revisa la duración, variantes y extras en Servicios.':
    'La durada total del servei no és vàlida. Revisa la durada, variants i extres a Serveis.',
  'El servicio ya no está disponible. Actualiza la lista y selecciona otro.':
    'El servei ja no està disponible. Actualitza la llista i selecciona’n un altre.',
  'El profesional ya no está disponible. Actualiza la agenda y selecciona otro.':
    'El professional ja no està disponible. Actualitza l’agenda i selecciona’n un altre.',
  'Tu sesión ha caducado. Vuelve a iniciar sesión antes de continuar.':
    'La sessió ha caducat. Torna a iniciar sessió abans de continuar.',
  'No tienes permiso para esta operación. Comprueba el acceso y la suscripción del negocio.':
    'No tens permís per a aquesta operació. Comprova l’accés i la subscripció del negoci.',
  'Se han realizado demasiados intentos. Espera un momento antes de volver a probar.':
    'S’han fet massa intents. Espera un moment abans de tornar-ho a provar.',
  'Revisa los campos del formulario: alguno falta o tiene un formato incorrecto.':
    'Revisa els camps del formulari: en falta algun o té un format incorrecte.',
  'No se pudo confirmar la operación. Actualiza la agenda para comprobar si se guardó antes de volver a intentarlo.':
    'No s’ha pogut confirmar l’operació. Actualitza l’agenda per comprovar si s’ha desat abans de tornar-ho a provar.',
  'No se pudo conectar con el servidor. Comprueba tu conexión y actualiza la agenda antes de reintentar.':
    'No s’ha pogut connectar amb el servidor. Comprova la connexió i actualitza l’agenda abans de tornar-ho a provar.',
  'Rojo: no disponible. Blanco: hueco libre; el servicio debe caber completo.':
    'Vermell: no disponible. Blanc: espai lliure; el servei hi ha de cabre complet.',
  'Esta franja no está disponible para este profesional':
    'Aquesta franja no està disponible per a aquest professional',
  'Comprobando disponibilidad…': 'Comprovant disponibilitat…',
  'No se ha podido comprobar la disponibilidad': 'No s’ha pogut comprovar la disponibilitat',
  'El servicio completo no cabe en este hueco. Elige otra hora o servicio.':
    'El servei complet no cap en aquest espai. Tria una altra hora o servei.',
  'Rojo: fuera del horario de trabajo o ausencia':
    'Vermell: fora de l’horari de treball o absència',
  'Este profesional no trabaja en esta franja': 'Aquest professional no treballa en aquesta franja',
  RESERVA: 'RESERVA',
  EN: 'EN',
  SEGUNDOS: 'SEGONS',
  'AGENDA PARA BARBERÍAS': 'AGENDA PER A BARBERS',
  TU: 'LA TEVA',
  'AGENDA,': 'AGENDA,',
  'SIEMPRE LLENA': 'SEMPRE PLENA',
  'Reservas online 24/7 y recordatorios automáticos. Sin comisiones.':
    'Reserves online 24/7 i recordatoris automàtics. Sense comissions.',
  'Tu próxima cita en la barbería, sin llamadas ni esperas.':
    'La teva propera cita al barber, sense trucades ni esperes.',
  'Reservas online': 'Reserves online',
  'para peluquerías': 'per a perruqueries',
  '¿Cómo quieres empezar?': 'Com vols començar?',
  'Para tu negocio': 'Per al teu negoci',
  'Navegación principal': 'Navegació principal',
  Producto: 'Producte',
  'Cómo funciona': 'Com funciona',
  'El recorrido completo': 'El recorregut complet',
  'Tres perfiles. Un negocio siempre sincronizado.': 'Tres perfils. Un negoci sempre sincronitzat.',
  'El negocio configura las reglas, el cliente reserva y el trabajador recibe su cita. Cada persona ve exactamente lo que necesita.':
    'El negoci configura les regles, el client reserva i el treballador rep la seva cita. Cada persona veu exactament el que necessita.',
  'Flujos por perfil': 'Fluxos per perfil',
  'Una cuenta, el perfil que necesites': 'Un compte, el perfil que necessitis',
  'Empieza por tu negocio y conecta al equipo cuando estés listo.':
    'Comença pel teu negoci i connecta l’equip quan estiguis a punt.',
  'Tus clientes y trabajadores acceden gratis. La suscripción de 16,99 € al mes corresponde únicamente al negocio.':
    'Els teus clients i treballadors hi accedeixen gratis. La subscripció de 16,99 € al mes correspon únicament al negoci.',
  'Crear mi negocio': 'Crear el meu negoci',
  'Pantallas reales del flujo': 'Pantalles reals del flux',
  'Desliza para verlas todas': 'Llisca per veure-les totes',
  'Todo el negocio en una sola agenda': 'Tot el negoci en una sola agenda',
  'El propietario controla la presencia pública, la operativa, el equipo, los clientes y la suscripción desde su panel.':
    'El propietari controla la presència pública, l’operativa, l’equip, els clients i la subscripció des del seu panell.',
  'Control completo del establecimiento': 'Control complet de l’establiment',
  'De descubrir un servicio a gestionar la cita': 'De descobrir un servei a gestionar la cita',
  'El cliente reserva desde el enlace del establecimiento, conserva su historial y puede ocuparse de los cambios permitidos sin llamar.':
    'El client reserva des de l’enllaç de l’establiment, conserva el seu historial i pot gestionar els canvis permesos sense trucar.',
  'Solo sus datos, reservas y recompensas': 'Només les seves dades, reserves i recompenses',
  'Su agenda, sin las llaves del negocio': 'La seva agenda, sense les claus del negoci',
  'El profesional tiene identidad propia y puede cambiar de establecimiento sin perder su cuenta, pero nunca entra en la administración del salón.':
    'El professional té identitat pròpia i pot canviar d’establiment sense perdre el compte, però mai entra en l’administració del saló.',
  'Solo su perfil y sus citas asignadas': 'Només el seu perfil i les seves cites assignades',
  'Crea y activa el negocio': 'Crea i activa el negoci',
  'El propietario entra con Google o correo, completa el onboarding y activa el plan mensual para abrir su panel.':
    'El propietari entra amb Google o correu, completa l’alta i activa el pla mensual per obrir el seu panell.',
  'Construye la página pública': 'Construeix la pàgina pública',
  'La ficha del negocio es el escaparate desde el que reservan los clientes.':
    'La fitxa del negoci és l’aparador des d’on reserven els clients.',
  'Define cuándo y qué se puede reservar': 'Defineix quan i què es pot reservar',
  'La disponibilidad nace de reglas reales, no de una lista de horas fija.':
    'La disponibilitat neix de regles reals, no d’una llista d’hores fixa.',
  'Organiza el equipo': 'Organitza l’equip',
  'El negocio puede trabajar con profesionales internos o con trabajadores que tengan su propia cuenta.':
    'El negoci pot treballar amb professionals interns o amb treballadors que tinguin el seu propi compte.',
  'Gestiona el día desde la agenda': 'Gestiona el dia des de l’agenda',
  'La agenda muestra cada profesional en su columna y evita perder el contexto del negocio.':
    'L’agenda mostra cada professional a la seva columna i evita perdre el context del negoci.',
  'Conoce y protege a tus clientes': 'Coneix i protegeix els teus clients',
  'Cada reserva alimenta automáticamente un CRM práctico para el trabajo diario.':
    'Cada reserva alimenta automàticament un CRM pràctic per a la feina diària.',
  'Mide y recupera negocio': 'Mesura i recupera negoci',
  'El resumen convierte las citas en decisiones concretas para llenar mejor la agenda.':
    'El resum converteix les cites en decisions concretes per omplir millor l’agenda.',
  'Controla cuenta y facturación': 'Controla el compte i la facturació',
  'La suscripción y los avisos se gestionan sin salir del producto.':
    'La subscripció i els avisos es gestionen sense sortir del producte.',
  'Accede con una cuenta real': 'Accedeix amb un compte real',
  'Reservar requiere sesión para proteger la agenda frente a reservas falsas y conservar el historial del cliente.':
    'Reservar requereix sessió per protegir l’agenda davant de reserves falses i conservar l’historial del client.',
  'Reserva desde el enlace o el QR': 'Reserva des de l’enllaç o el QR',
  'No hace falta buscar el negocio dentro de un marketplace ni descargar otra aplicación.':
    'No cal buscar el negoci dins d’un marketplace ni descarregar una altra aplicació.',
  'Recibe una hora realmente disponible': 'Rep una hora realment disponible',
  'Cada opción se calcula en ese momento con todas las reglas configuradas por el negocio.':
    'Cada opció es calcula en aquell moment amb totes les regles configurades pel negoci.',
  'Gestiona la cita desde Mis reservas': 'Gestiona la cita des de Les meves reserves',
  'El cliente mantiene el control sin llamar mientras se encuentre dentro del plazo permitido.':
    'El client manté el control sense trucar mentre es trobi dins del termini permès.',
  'Vuelve sin empezar de cero': 'Torna sense començar de zero',
  'Las herramientas de relación solo aparecen cuando el negocio decide activarlas.':
    'Les eines de relació només apareixen quan el negoci decideix activar-les.',
  'Crea una cuenta gratuita de trabajador': 'Crea un compte gratuït de treballador',
  'Es un tercer perfil independiente: no necesita abrir una peluquería ni contratar una suscripción.':
    'És un tercer perfil independent: no necessita obrir una perruqueria ni contractar una subscripció.',
  'Únete por invitación o mediante tu UID': 'Uneix-te per invitació o mitjançant el teu UID',
  'La vinculación no comparte contraseñas ni convierte al trabajador en propietario del negocio.':
    'La vinculació no comparteix contrasenyes ni converteix el treballador en propietari del negoci.',
  'Consulta únicamente tu trabajo': 'Consulta únicament la teva feina',
  'La agenda del trabajador reúne las próximas citas que tiene asignadas en todos sus salones.':
    'L’agenda del treballador reuneix les properes cites que té assignades a tots els seus salons.',
  'Permisos separados por diseño': 'Permisos separats per disseny',
  'Ser parte de un equipo nunca permite administrar ese negocio.':
    'Formar part d’un equip mai permet administrar aquell negoci.',
  'Agenda diaria de Korttes con una columna por profesional y citas distribuidas por hora':
    'Agenda diària de Korttes amb una columna per professional i cites distribuïdes per hora',
  'Agenda diaria': 'Agenda diària',
  'Resumen del negocio en Korttes con ingresos, citas y estadísticas':
    'Resum del negoci a Korttes amb ingressos, cites i estadístiques',
  'Resumen y estadísticas': 'Resum i estadístiques',
  'Pantalla de Korttes donde el cliente elige el servicio':
    'Pantalla de Korttes on el client tria el servei',
  '1 · Servicio': '1 · Servei',
  'Calendario de Korttes donde el cliente elige el día':
    'Calendari de Korttes on el client tria el dia',
  '2 · Día': '2 · Dia',
  'Pantalla de Korttes donde el cliente elige profesional':
    'Pantalla de Korttes on el client tria professional',
  '3 · Profesional': '3 · Professional',
  'Pantalla de Korttes donde el cliente elige una hora disponible':
    'Pantalla de Korttes on el client tria una hora disponible',
  '4 · Hora': '4 · Hora',
  'Confirmación de una reserva en Korttes': 'Confirmació d’una reserva a Korttes',
  '5 · Confirmación': '5 · Confirmació',
  'Panel Mis reservas de Korttes con fidelidad, próxima cita y lista de espera':
    'Panell Les meves reserves de Korttes amb fidelitat, propera cita i llista d’espera',
  '6 · Gestión': '6 · Gestió',
  'Panel de trabajador en Korttes con UID, salones vinculados, agenda y perfil':
    'Panell de treballador a Korttes amb UID, salons vinculats, agenda i perfil',
  'Panel del trabajador': 'Panell del treballador',
  'El negocio prepara': 'El negoci prepara',
  'Horarios, servicios, equipo y reglas': 'Horaris, serveis, equip i regles',
  'El cliente reserva': 'El client reserva',
  'Servicio, día, profesional y hora': 'Servei, dia, professional i hora',
  'El equipo lo recibe': 'L’equip ho rep',
  'Una cita, en la agenda correcta': 'Una cita, a l’agenda correcta',
  'Nombre, enlace público, dirección, teléfono y zona horaria.':
    'Nom, enllaç públic, adreça, telèfon i zona horària.',
  'Primer horario, profesional y servicio durante el alta.':
    'Primer horari, professional i servei durant l’alta.',
  'Un único plan de 16,99 € al mes, sin permanencia ni comisión por cita.':
    'Un únic pla de 16,99 € al mes, sense permanència ni comissió per cita.',
  'Logo, datos de contacto, Instagram y aviso opcional para clientes.':
    'Logo, dades de contacte, Instagram i avís opcional per a clients.',
  'Visibilidad controlada, enlace directo y código QR descargable.':
    'Visibilitat controlada, enllaç directe i codi QR descarregable.',
  'Enlace de Google para solicitar reseñas después de una visita.':
    'Enllaç de Google per demanar ressenyes després d’una visita.',
  'Horario semanal, descansos y festivos o cierres concretos.':
    'Horari setmanal, descansos i festius o tancaments concrets.',
  'Servicios con nombre, duración y precio.': 'Serveis amb nom, durada i preu.',
  'Asignación de uno, varios o todos los profesionales a cada servicio.':
    'Assignació d’un, diversos o tots els professionals a cada servei.',
  'Alta por nombre, UID personal o enlace de invitación.':
    'Alta per nom, UID personal o enllaç d’invitació.',
  'Horario y disponibilidad individual por profesional.':
    'Horari i disponibilitat individual per professional.',
  'Reglas propias de antelación, cancelación y límite diario de citas.':
    'Regles pròpies d’antelació, cancel·lació i límit diari de cites.',
  'Vista diaria y mensual con navegación por fechas.':
    'Vista diària i mensual amb navegació per dates.',
  'Creación manual de citas y movimiento a otro hueco disponible.':
    'Creació manual de cites i moviment a un altre buit disponible.',
  'Bloqueo de descansos o imprevistos para una persona o todo el salón.':
    'Bloqueig de descansos o imprevistos per a una persona o tot el saló.',
  'Cancelar, llamar, marcar una ausencia o deshacerla desde la cita.':
    'Cancel·lar, trucar, marcar una absència o desfer-la des de la cita.',
  'Buscador, filtro de ausencias, historial, gasto, notas y fidelidad.':
    'Cercador, filtre d’absències, historial, despesa, notes i fidelitat.',
  'Bloqueo y desbloqueo manual de clientes.': 'Bloqueig i desbloqueig manual de clients.',
  'Límites de ausencias, citas activas, reservas del mismo día y cambios online.':
    'Límits d’absències, cites actives, reserves del mateix dia i canvis online.',
  'Bloqueo automático al superar el máximo de ausencias definido.':
    'Bloqueig automàtic en superar el màxim d’absències definit.',
  'Ingresos, citas, ticket medio, horas punta y evolución mensual.':
    'Ingressos, cites, tiquet mitjà, hores punta i evolució mensual.',
  'Rendimiento por empleado, recurrentes frente a nuevos y tasa de ausencias.':
    'Rendiment per empleat, recurrents davant de nous i taxa d’absències.',
  'Lista de espera, recordatorio para volver y solicitud de reseñas.':
    'Llista d’espera, recordatori per tornar i sol·licitud de ressenyes.',
  'Fidelización opcional con visitas y recompensa elegidas por el negocio.':
    'Fidelització opcional amb visites i recompensa triades pel negoci.',
  'Pago, facturas y cancelación mediante el portal seguro de Stripe.':
    'Pagament, factures i cancel·lació mitjançant el portal segur de Stripe.',
  'Datos fiscales adaptados a España y Andorra.': 'Dades fiscals adaptades a Espanya i Andorra.',
  'Notificaciones Web Push y PWA instalable en el móvil.':
    'Notificacions Web Push i PWA instal·lable al mòbil.',
  'Un mes gratis cuando otro negocio se suscribe con tu código.':
    'Un mes gratis quan un altre negoci se subscriu amb el teu codi.',
  'Registro e inicio de sesión con Google o correo y contraseña.':
    'Registre i inici de sessió amb Google o correu i contrasenya.',
  'La sesión permanece iniciada en el dispositivo.': 'La sessió es manté iniciada al dispositiu.',
  'Antes de confirmar, Korttes muestra con qué cuenta se está reservando y permite cambiarla.':
    'Abans de confirmar, Korttes mostra amb quin compte s’està reservant i permet canviar-lo.',
  'Consulta el perfil, la dirección, el teléfono y los avisos del establecimiento.':
    'Consulta el perfil, l’adreça, el telèfon i els avisos de l’establiment.',
  'Elige servicio, día, profesional y hora, en ese orden.':
    'Tria servei, dia, professional i hora, en aquest ordre.',
  'La duración completa del servicio queda ocupada para evitar solapamientos.':
    'La durada completa del servei queda ocupada per evitar solapaments.',
  'Horarios del salón y del profesional, descansos, festivos y bloqueos.':
    'Horaris del saló i del professional, descansos, festius i bloquejos.',
  'Servicios que realiza cada profesional y citas que ya están ocupando tiempo.':
    'Serveis que fa cada professional i cites que ja estan ocupant temps.',
  'Límites de citas activas, ausencias y reservas para el mismo día.':
    'Límits de cites actives, absències i reserves per al mateix dia.',
  'Consulta próximas citas, anteriores, canceladas y ausencias.':
    'Consulta properes cites, anteriors, cancel·lades i absències.',
  'Añade la cita al calendario del teléfono.': 'Afegeix la cita al calendari del telèfon.',
  'Mueve la reserva sin perder la hora original hasta confirmar la nueva.':
    'Mou la reserva sense perdre l’hora original fins a confirmar la nova.',
  'Cancela indicando un motivo o contacta con el negocio cuando el plazo ya terminó.':
    'Cancel·la indicant un motiu o contacta amb el negoci quan el termini ja hagi acabat.',
  'Lista de espera y aviso Push cuando se libera un hueco compatible.':
    'Llista d’espera i avís Push quan s’allibera un buit compatible.',
  'Tarjeta de fidelidad digital con la recompensa definida por el establecimiento.':
    'Targeta de fidelitat digital amb la recompensa definida per l’establiment.',
  'Recordatorio para volver y valoración después de la visita.':
    'Recordatori per tornar i valoració després de la visita.',
  'Instalación opcional como PWA para entrar y recibir avisos más rápido.':
    'Instal·lació opcional com a PWA per entrar i rebre avisos més ràpid.',
  'Registro autónomo con Google o correo.': 'Registre autònom amb Google o correu.',
  'El perfil puede existir aunque todavía no pertenezca a ningún salón.':
    'El perfil pot existir encara que no pertanyi a cap saló.',
  'Korttes genera un UID personal que no cambia al cambiar de trabajo.':
    'Korttes genera un UID personal que no canvia en canviar de feina.',
  'El salón puede añadir el UID desde su panel.': 'El saló pot afegir el UID des del seu panell.',
  'Un enlace de invitación enlaza la cuenta durante el registro o después.':
    'Un enllaç d’invitació vincula el compte durant el registre o després.',
  'La misma cuenta puede estar vinculada a más de un establecimiento.':
    'El mateix compte pot estar vinculat a més d’un establiment.',
  'Fecha, hora, cliente, servicio y establecimiento.': 'Data, hora, client, servei i establiment.',
  'Perfil personal y nombre visible para clientes.':
    'Perfil personal i nom visible per als clients.',
  'El salón decide su horario, servicios, disponibilidad y si aparece activo.':
    'El saló decideix el seu horari, serveis, disponibilitat i si apareix actiu.',
  'Sin acceso a facturación, estadísticas o configuración del salón.':
    'Sense accés a facturació, estadístiques o configuració del saló.',
  'Sin acceso al CRM completo ni a las citas de otros profesionales.':
    'Sense accés al CRM complet ni a les cites d’altres professionals.',
  'El propietario puede quitarlo del equipo sin borrar su cuenta personal.':
    'El propietari pot treure’l de l’equip sense esborrar el seu compte personal.',
  Precio: 'Preu',
  Preguntas: 'Preguntes',
  'Crear cuenta': 'Crea un compte',
  'Reservas para peluquerías y barberías': 'Reserves per a perruqueries i barberies',
  'Software de reservas para peluquerías y barberías | Korttes':
    'Programari de reserves per a perruqueries i barberies | Korttes',
  'Agenda, reservas online, clientes y equipo en una sola app. Sin comisiones ni permanencia por 16,99 € al mes.':
    'Agenda, reserves en línia, clients i equip en una sola app. Sense comissions ni permanència per 16,99 € al mes.',
  'Acceso a Korttes': 'Accés a Korttes',
  'Accede a Korttes como negocio, cliente o trabajador.':
    'Accedeix a Korttes com a negoci, client o treballador.',
  'Información legal | Korttes': 'Informació legal | Korttes',
  'Documentación legal, privacidad, condiciones y política de cookies de Korttes.':
    'Documentació legal, privacitat, condicions i política de galetes de Korttes.',
  'Más sillas': 'Més cadires',
  'ocupadas.': 'ocupades.',
  'Menos llamadas.': 'Menys trucades.',
  'Agenda, reservas, equipo y clientes en un solo lugar. Tus clientes reservan 24/7 y tú mantienes el control.':
    'Agenda, reserves, equip i clients en un sol lloc. Els teus clients reserven 24/7 i tu mantens el control.',
  'Empieza con Korttes': 'Comença amb Korttes',
  'Ver cómo funciona': 'Mira com funciona',
  'Sin comisiones': 'Sense comissions',
  'Sin permanencia': 'Sense permanència',
  'Todo incluido': 'Tot inclòs',
  'Hoy · 16:30 · Laura': 'Avui · 16:30 · Laura',
  'Comisión por cita': 'Comissió per cita',
  'Profesionales y servicios': 'Professionals i serveis',
  'Precio claro': 'Preu clar',
  'Todo el negocio, conectado': 'Tot el negoci, connectat',
  'Deja de gestionar citas en cinco sitios distintos.':
    'Deixa de gestionar cites en cinc llocs diferents.',
  'Korttes reúne la agenda, el equipo y la relación con tus clientes para que cada reserva termine exactamente donde debe.':
    'Korttes reuneix l’agenda, l’equip i la relació amb els teus clients perquè cada reserva acabi exactament on toca.',
  'Una agenda que se entiende de un vistazo': 'Una agenda que s’entén d’un cop d’ull',
  'Consulta el día o el mes, mueve citas y bloquea huecos sin perder el contexto de cada profesional.':
    'Consulta el dia o el mes, mou cites i bloqueja buits sense perdre el context de cada professional.',
  'Tu equipo, con sus propias reglas': 'El teu equip, amb les seves pròpies regles',
  'Asigna servicios, horarios y citas a cada profesional. Cada trabajador ve únicamente lo que necesita.':
    'Assigna serveis, horaris i cites a cada professional. Cada treballador veu només el que necessita.',
  'Protección frente a las ausencias': 'Protecció davant les absències',
  'Define límites, registra ausencias y evita que una reserva fantasma vuelva a ocupar una silla.':
    'Defineix límits, registra absències i evita que una reserva fantasma torni a ocupar una cadira.',
  'Avisos sin pagar cada mensaje': 'Avisos sense pagar cada missatge',
  'Korttes utiliza notificaciones push para avisar de nuevas citas, cambios y cancelaciones.':
    'Korttes utilitza notificacions push per avisar de noves cites, canvis i cancel·lacions.',
  'Fidelización a tu manera': 'Fidelització a la teva manera',
  'Activa una tarjeta digital, elige las visitas necesarias y decide qué recompensa recibe el cliente.':
    'Activa una targeta digital, tria les visites necessàries i decideix quina recompensa rep el client.',
  'Clientes que vuelven y dejan reseña': 'Clients que tornen i deixen ressenya',
  'Detecta quién lleva tiempo sin venir, recupera citas y dirige a los clientes satisfechos a Google.':
    'Detecta qui fa temps que no ve, recupera cites i dirigeix els clients satisfets a Google.',
  'Menos huecos perdidos': 'Menys buits perduts',
  'Una ausencia no debería costarte todo el día.': 'Una absència no t’hauria de costar tot el dia.',
  'Configura tus normas de reserva, controla las ausencias y permite que una lista de espera recupere los huecos que vuelven a quedar libres.':
    'Configura les normes de reserva, controla les absències i permet que una llista d’espera recuperi els buits que tornen a quedar lliures.',
  'Límite configurable de citas y ausencias': 'Límit configurable de cites i absències',
  'Cancelación y cambio de cita desde el móvil': 'Cancel·lació i canvi de cita des del mòbil',
  'Lista de espera para huecos liberados': 'Llista d’espera per als buits alliberats',
  'Bloqueos manuales para descansos e imprevistos':
    'Bloquejos manuals per a descansos i imprevistos',
  'Hueco liberado': 'Buit alliberat',
  'Avisamos a tu lista de espera': 'Avisem la teva llista d’espera',
  'Tus clientes pueden ocupar el hueco sin que tengas que llamar a nadie.':
    'Els teus clients poden ocupar el buit sense que hagis de trucar a ningú.',
  'Listo en tres pasos': 'A punt en tres passos',
  'Tu agenda online antes del próximo corte.': 'La teva agenda online abans del pròxim tall.',
  'Configura tu espacio': 'Configura el teu espai',
  'Añade horarios, servicios, precios y profesionales.':
    'Afegeix horaris, serveis, preus i professionals.',
  'Comparte tu enlace': 'Comparteix el teu enllaç',
  'Ponlo en Instagram, Google, WhatsApp o en el QR de tu local.':
    'Posa’l a Instagram, Google, WhatsApp o al QR del teu local.',
  'Recibe reservas': 'Rep reserves',
  'Cada cita entra en la agenda del profesional correcto y avisa a las personas implicadas.':
    'Cada cita entra a l’agenda del professional correcte i avisa les persones implicades.',
  'Un único plan': 'Un únic pla',
  'Todo Korttes. Sin letra pequeña.': 'Tot Korttes. Sense lletra petita.',
  'Reservas, equipo, clientes, estadísticas y fidelización incluidos desde el primer día.':
    'Reserves, equip, clients, estadístiques i fidelització inclosos des del primer dia.',
  'Tarifa plana mensual': 'Tarifa plana mensual',
  mes: 'mes',
  'Reservas y clientes ilimitados': 'Reserves i clients il·limitats',
  'Profesionales y servicios ilimitados': 'Professionals i serveis il·limitats',
  'Todas las funciones incluidas': 'Totes les funcions incloses',
  'Sin comisiones y sin permanencia': 'Sense comissions i sense permanència',
  'Crear mi cuenta': 'Crear el meu compte',
  'Lo que querrás saber antes de empezar.': 'El que voldràs saber abans de començar.',
  '¿Mis clientes tienen que descargar una app?': 'Els meus clients han de descarregar una app?',
  'No. Pueden reservar desde el enlace de tu peluquería con Google o correo. Si quieren recibir avisos, pueden instalar Korttes como PWA en su móvil.':
    'No. Poden reservar des de l’enllaç de la teva perruqueria amb Google o correu. Si volen rebre avisos, poden instal·lar Korttes com a PWA al mòbil.',
  '¿Puedo añadir varios trabajadores?': 'Puc afegir diversos treballadors?',
  'Sí. Puedes añadir profesionales, configurar sus horarios y asignar qué servicios realiza cada uno. También pueden acceder con su propia cuenta.':
    'Sí. Pots afegir professionals, configurar els seus horaris i assignar quins serveis fa cadascun. També poden accedir amb el seu propi compte.',
  '¿Korttes cobra comisión por cada reserva?': 'Korttes cobra comissió per cada reserva?',
  'No. La suscripción cuesta 16,99 € al mes y no añadimos comisiones por cita ni límites artificiales de reservas.':
    'No. La subscripció costa 16,99 € al mes i no afegim comissions per cita ni límits artificials de reserves.',
  '¿Puedo cancelar cuando quiera?': 'Puc cancel·lar quan vulgui?',
  'Sí. No hay permanencia. Puedes gestionar o cancelar la suscripción desde tu panel.':
    'Sí. No hi ha permanència. Pots gestionar o cancel·lar la subscripció des del teu panell.',
  '¿Sirve para barberías y centros de estética?': 'Serveix per a barberies i centres d’estètica?',
  'Sí. Korttes funciona para negocios que reservan servicios por tiempo y profesional: peluquerías, barberías y pequeños centros de estética.':
    'Sí. Korttes funciona per a negocis que reserven serveis per temps i professional: perruqueries, barberies i petits centres d’estètica.',
  'Tu próxima reserva puede entrar sola': 'La teva pròxima reserva pot entrar sola',
  'Abre tu agenda mientras tú sigues trabajando.':
    'Obre la teva agenda mentre tu continues treballant.',
  'Reservas online para peluquerías, barberías y centros de estética.':
    'Reserves online per a perruqueries, barberies i centres d’estètica.',
  Acceso: 'Accés',
  'Elegir perfil': 'Triar perfil',
  'Reservar como cliente': 'Reservar com a client',
  'Hecho para que tu agenda trabaje contigo.': 'Fet perquè la teva agenda treballi amb tu.',
  'Viernes, 22 de agosto': 'Divendres, 22 d’agost',
  'En directo': 'En directe',
  'Corte + barba': 'Tall + barba',
  Color: 'Color',
  '¿Cómo quieres': 'Com vols',
  'entrar?': 'entrar?',
  'Gestionar mi negocio': 'Gestionar el meu negoci',
  'Entrar como trabajador': 'Entrar com a treballador',
  '¿Todavía no usas Korttes?': 'Encara no fas servir Korttes?',
  Legal: 'Legal',
  'Documentos legales': 'Documents legals',
  'Política de privacidad': 'Política de privacitat',
  'Términos y condiciones': 'Termes i condicions',
  'Política de cookies': 'Política de galetes',
  'Aviso legal': 'Avís legal',
  'Última actualización': 'Última actualització',
  'Documento no encontrado': 'Document no trobat',
  'Subir logo': 'Puja el logo',
  Cambiar: 'Canvia',
  'Subiendo…': 'Pujant…',
  'Logo actualizado': 'Logo actualitzat',
  'No se ha podido subir el logo': 'No s’ha pogut pujar el logo',
  'Aviso para clientes': 'Avís per a clients',
  'Ej. No disponemos de datáfono': 'Ex. No disposem de datàfon',
  'Visible para clientes': 'Visible per a clients',
  'Si lo desactivas, tu página pública deja de ser accesible':
    'Si ho desactives, la teva pàgina pública deixa de ser accessible',
  'Código QR': 'Codi QR',
  'Imprímelo en tu local para que reserven al instante':
    'Imprimeix-lo al teu local perquè reservin a l’instant',
  'Descargar QR': 'Descarrega el QR',
  'Datos de facturación': 'Dades de facturació',
  'Aparecerán en tus facturas.': 'Apareixeran a les teves factures.',
  España: 'Espanya',
  'Nombre o razón social': 'Nom o raó social',
  Provincia: 'Província',
  Ciudad: 'Ciutat',
  'Código postal': 'Codi postal',
  'Activar notificaciones': 'Activa les notificacions',
  'Notificaciones activadas': 'Notificacions activades',
  'No te pierdas ninguna cita': 'No et perdis cap cita',
  'Avísame de nuevas reservas y cancelaciones': 'Avisa’m de noves reserves i cancel·lacions',
  'Avísame si cambia alguna de mis citas': 'Avisa’m si canvia alguna de les meves cites',
  'Añade korttes a tu pantalla de inicio para recibir avisos':
    'Afegeix korttes a la pantalla d’inici per rebre avisos',
  'Has bloqueado las notificaciones en el navegador': 'Has blocat les notificacions al navegador',
  'Invita y gana': 'Convida i guanya',
  'Invita y gana un mes gratis': 'Convida i guanya un mes gratis',
  'Cuando otra peluquería se suscriba con tu código, te regalamos un mes gratis. Sin límite.':
    'Quan una altra perruqueria es subscrigui amb el teu codi, et regalem un mes gratis. Sense límit.',
  'Tu código': 'El teu codi',
  'Compartir invitación': 'Comparteix la invitació',
  'Meses gratis ganados': 'Mesos gratis guanyats',
  'Código copiado': 'Codi copiat',
  'Te invito a korttes, el sistema de reservas para peluquerías. Usa mi código {code} al suscribirte.':
    'Et convido a korttes, el sistema de reserves per a perruqueries. Fes servir el meu codi {code} en subscriure’t.',
  '¿Te han invitado? Código': 'T’han convidat? Codi',
  'Ayuda y soporte': 'Ajuda i suport',
  'Cuenta y privacidad': 'Compte i privacitat',
  'Perfiles vinculados': 'Perfils vinculats',
  Negocio: 'Negoci',
  Cliente: 'Client',
  Trabajador: 'Treballador',
  Volver: 'Tornar',
  'Eliminar cuenta': 'Eliminar el compte',
  'Eliminar tu cuenta es permanente. Se cerrará tu sesión y eliminaremos tus perfiles y datos personales.':
    'Eliminar el teu compte és permanent. Es tancarà la sessió i eliminarem els teus perfils i dades personals.',
  'Tu suscripción se cancelará inmediatamente y tu página de reservas dejará de estar disponible.':
    'La teva subscripció es cancel·larà immediatament i la teva pàgina de reserves deixarà d’estar disponible.',
  'Tu página de reservas dejará de estar disponible.':
    'La teva pàgina de reserves deixarà d’estar disponible.',
  'Tus próximas citas se cancelarán y tus reservas anteriores quedarán anonimizadas.':
    'Les teves properes cites es cancel·laran i les reserves anteriors quedaran anonimitzades.',
  'Dejarás de estar vinculado a tus salones.': 'Deixaràs d’estar vinculat als teus salons.',
  'Quiero eliminar mi cuenta': 'Vull eliminar el meu compte',
  'Escribe tu correo para confirmar': 'Escriu el teu correu per confirmar',
  'Eliminar mi cuenta': 'Eliminar el meu compte',
  'Eliminando…': 'Eliminant…',
  Cancelar: 'Cancel·lar',
  'Tu cuenta se ha eliminado': 'El teu compte s’ha eliminat',
  'No se ha podido eliminar la cuenta': 'No s’ha pogut eliminar el compte',
  'Nueva cita': 'Nova cita',
  'Crear la cita': 'Crea la cita',
  'Cita movida': 'Cita moguda',
  'Mover cita': 'Mou la cita',
  'Toca un hueco para mover la cita': 'Toca un buit per moure la cita',
  'Ese hueco no está disponible': 'Aquest buit no està disponible',
  'No quedan huecos disponibles hoy para ese servicio y profesional':
    'No queden hores disponibles avui per a aquest servei i professional',
  'Ningún profesional disponible puede realizar todos los servicios':
    'Cap professional disponible pot fer tots els serveis',
  'El profesional seleccionado no realiza este servicio':
    'El professional seleccionat no fa aquest servei',
  Servicio: 'Servei',
  Fidelización: 'Fidelització',
  Reseñas: 'Ressenyes',
  'Recordar a clientes': 'Recordar als clients',
  'Activar recordatorios': 'Activa els recordatoris',
  'Semanas desde la última visita': 'Setmanes des de l’última visita',
  'Detecta a los clientes que llevan tiempo sin volver para que no se te escapen.':
    'Detecta els clients que fa temps que no tornen perquè no se t’escapin.',
  'Hace {n} semanas de tu última cita en {salon}':
    'Fa {n} setmanes de la teva última cita a {salon}',
  reseñas: 'ressenyes',
  reseña: 'ressenya',
  'Sin reseñas todavía': 'Encara sense ressenyes',
  'Enlace de reseñas de Google': 'Enllaç de ressenyes de Google',
  'Añade tu enlace de Google en Perfil para enviar a los clientes contentos a dejar reseña.':
    'Afegeix el teu enllaç de Google a Perfil per enviar els clients contents a deixar ressenya.',
  '¿Qué tal tu visita en {salon}?': 'Què tal la teva visita a {salon}?',
  '¡Gracias por tu valoración!': 'Gràcies per la teva valoració!',
  'Déjanos una reseña en Google': 'Deixa’ns una ressenya a Google',
  '¡Gracias por tu opinión!': 'Gràcies per la teva opinió!',
  'Cuéntanos qué podemos mejorar': 'Explica’ns què podem millorar',
  Enviar: 'Envia',
  'Premia a tus clientes recurrentes con la recompensa que tú decidas.':
    'Premia els teus clients recurrents amb la recompensa que tu decideixis.',
  'Activar tarjeta de fidelidad': 'Activa la targeta de fidelitat',
  'Visitas para la recompensa': 'Visites per a la recompensa',
  Recompensa: 'Recompensa',
  'Ej. Un corte gratis': 'Ex. Un tall gratis',
  'Tras {n} visitas, el cliente consigue: {reward}':
    'Després de {n} visites, el client aconsegueix: {reward}',
  Fidelidad: 'Fidelitat',
  'Recompensa entregada': 'Recompensa lliurada',
  '¡Recompensa lista!': 'Recompensa a punt!',
  'Bloquear hueco': 'Bloqueja el buit',
  'Hueco bloqueado': 'Buit bloquejat',
  'Hay una cita en ese hueco': 'Hi ha una cita en aquest buit',
  '¿Quitar este bloqueo?': 'Treure aquest bloqueig?',
  Duración: 'Durada',
  'Motivo (opcional)': 'Motiu (opcional)',
  'Bloquear todo el salón': 'Bloqueja tot el saló',
  'Todo el salón': 'Tot el saló',
  'He leído y acepto los': 'He llegit i accepto els',
  Términos: 'Termes',
  'y la': 'i la',
  'Al continuar con Google aceptas los Términos y la Política de privacidad.':
    'En continuar amb Google acceptes els Termes i la Política de privacitat.',
  'Reserva en tu peluquería en 30 segundos': 'Reserva a la teva perruqueria en 30 segons',
  'Sin llamadas ni esperas.': 'Sense trucades ni esperes.',
  'Para reservar, abre el enlace o escanea el QR de tu peluquería.':
    'Per reservar, obre l’enllaç o escaneja el QR de la teva perruqueria.',
  '¿No tienes el enlace? Pídeselo a tu peluquería.':
    'No tens l’enllaç? Demana’l a la teva perruqueria.',
  Entrar: 'Entra',
  'Crea tu cuenta': 'Crea el teu compte',
  'Correo electrónico': 'Correu electrònic',
  Contraseña: 'Contrasenya',
  'Entrando…': 'Entrant…',
  '¿Aún no tienes cuenta?': 'Encara no tens compte?',
  Regístrate: "Registra't",
  '¿Ya tienes cuenta?': 'Ja tens compte?',
  'Crear la cuenta': 'Crea el compte',
  'Creando…': 'Creant…',
  'Accede a tu panel': 'Accedeix al teu panell',
  'Empieza a recibir reservas en cinco minutos': 'Comença a rebre reserves en cinc minuts',
  'Tu peluquería': 'La teva perruqueria',
  'Nombre de la peluquería': 'Nom de la perruqueria',
  Dirección: 'Adreça',
  Teléfono: 'Telèfon',
  'Enlace público': 'Enllaç públic',
  'Tus clientes reservarán aquí': 'Els teus clients reservaran aquí',
  'Horario semanal': 'Horari setmanal',
  Cerrado: 'Tancat',
  Abre: 'Obre',
  Cierra: 'Tanca',
  Descanso: 'Descans',
  'Sin descanso': 'Sense descans',
  'Equipo y servicios': 'Equip i serveis',
  'Primer peluquero/a': 'Primer perruquer/a',
  'Primer servicio': 'Primer servei',
  'Duración (min)': 'Durada (min)',
  'Precio (€)': 'Preu (€)',
  'Corte de pelo': 'Tall de cabell',
  Siguiente: 'Següent',
  Atrás: 'Enrere',
  'Terminar la configuración': 'Acaba la configuració',
  'Configurando…': 'Configurant…',
  'Este enlace ya está cogido': 'Aquest enllaç ja està agafat',
  Agenda: 'Agenda',
  Ajustes: 'Ajustos',
  Hoy: 'Avui',
  Día: 'Dia',
  Mes: 'Mes',
  Resumen: 'Resum',
  Citas: 'Cites',
  'Ticket medio': 'Tiquet mitjà',
  'Esta semana': 'Aquesta setmana',
  Agendadas: 'Agendades',
  Realizadas: 'Realitzades',
  'Últimos 30 días': 'Últims 30 dies',
  Cancelaciones: 'Cancel·lacions',
  Ausencias: 'Absències',
  '% ausencias': '% absències',
  'Evolución mensual': 'Evolució mensual',
  'Rendimiento por empleado': 'Rendiment per empleat',
  Empleado: 'Empleat',
  Totales: 'Totals',
  'Este año': 'Aquest any',
  Histórico: 'Històric',
  Facturación: 'Facturació',
  'Horas punta': 'Hores punta',
  'Clientes recurrentes': 'Clients recurrents',
  'Clientes nuevos': 'Clients nous',
  Protección: 'Protecció',
  'Máximo de ausencias': 'Màxim d’absències',
  'Después de estas ausencias, el cliente no podrá reservar online.':
    'Després d’aquestes absències, el client no podrà reservar online.',
  'Sin límite': 'Sense límit',
  'Máximo de citas activas': 'Màxim de cites actives',
  'Citas próximas que un cliente puede tener a la vez.':
    'Cites pròximes que un client pot tenir alhora.',
  'Permitir reservas el mismo día': 'Permetre reserves el mateix dia',
  'Mensaje para clientes sancionados': 'Missatge per a clients sancionats',
  Opcional: 'Opcional',
  'Clientes bloqueados': 'Clients bloquejats',
  'Ningún cliente bloqueado': 'Cap client bloquejat',
  Desbloquear: 'Desbloqueja',
  'Ya tienes el máximo de citas reservadas': 'Ja tens el màxim de cites reservades',
  'Este salón no permite reservar para hoy': 'Aquest saló no permet reservar per avui',
  'No puedes reservar online en este salón': 'No pots reservar en línia en aquest saló',
  Clientes: 'Clients',
  'Buscar por nombre o teléfono': 'Cerca per nom o telèfon',
  'Aún no tienes clientes': 'Encara no tens clients',
  Bloqueado: 'Bloquejat',
  'Total gastado': 'Total gastat',
  Notas: 'Notes',
  Bloquear: 'Bloqueja',
  Historial: 'Historial',
  'Sin citas': 'Cap cita',
  'Soy trabajador': 'Soc treballador',
  'Accede como trabajador': 'Accedeix com a treballador',
  'Crea tu cuenta de trabajador': 'Crea el teu compte de treballador',
  'Mi código': 'El meu codi',
  'Comparte este código para que un salón te añada':
    'Comparteix aquest codi perquè un saló t’afegeixi',
  'Mis salones': 'Els meus salons',
  'Aún no estás en ningún salón': 'Encara no estàs en cap saló',
  'Código de invitación': 'Codi d’invitació',
  Unirme: 'Uneix-te',
  'Te has unido a': 'T’has unit a',
  'Mi agenda': 'La meva agenda',
  'Mi perfil': 'El meu perfil',
  Copiado: 'Copiat',
  'Código del trabajador (UID)': 'Codi del treballador (UID)',
  'Enlace de invitación': 'Enllaç d’invitació',
  'Envíaselo a un trabajador para que se una a tu equipo.':
    'Envia’l a un treballador perquè s’uneixi al teu equip.',
  Copiar: 'Copia',
  'Añadido al equipo': 'Afegit a l’equip',
  'UID no encontrado': 'UID no trobat',
  'Ya está en tu equipo': 'Ja és al teu equip',
  'Reparto actualizado': 'Repartiment actualitzat',
  'Reservas sin profesional elegido': 'Reserves sense professional triat',
  'Decide cómo se reparten automáticamente entre las personas disponibles.':
    'Decideix com es reparteixen automàticament entre les persones disponibles.',
  'Método de reparto': 'Mètode de repartiment',
  'Equilibrar por número de citas': 'Equilibrar per nombre de cites',
  'Equilibrar por tiempo ocupado': 'Equilibrar per temps ocupat',
  'Rotación automática': 'Rotació automàtica',
  'Priorizar el orden del equipo': 'Prioritzar l’ordre de l’equip',
  'Disponible al devolver el importe pendiente completo.':
    'Disponible en retornar l’import pendent complet.',
  Festivos: 'Festius',
  'Sin días festivos': 'Cap dia festiu',
  'Si no defines nada, sigue el horario del salón.':
    'Si no defineixes res, segueix l’horari del saló.',
  'Sin citas este día': 'Sense cites aquest dia',
  Todos: 'Tots',
  'Cancelar la cita': 'Cancel·la la cita',
  Cancelada: 'Cancel·lada',
  Ausencia: 'Absència',
  'No se presentó': 'No s’ha presentat',
  Deshacer: 'Desfés',
  Perfil: 'Perfil',
  Horario: 'Horari',
  Equipo: 'Equip',
  Servicios: 'Serveis',
  Guardar: 'Desa',
  'Guardando…': 'Desant…',
  'Cambios guardados': 'Canvis desats',
  'Copiar el enlace': "Copia l'enllaç",
  'Enlace copiado': 'Enllaç copiat',
  Añadir: 'Afegeix',
  Nombre: 'Nom',
  Activo: 'Actiu',
  Inactivo: 'Inactiu',
  Eliminar: 'Elimina',
  'Cerrar sesión': 'Tanca la sessió',
  'Comparte este enlace con tus clientes': 'Comparteix aquest enllaç amb els teus clients',
  'Aún no tienes ningún servicio': 'Encara no tens cap servei',
  'Aún no tienes equipo': 'Encara no tens equip',
  'No se ha podido guardar': 'No s’ha pogut desar',
  'Elige un servicio': 'Tria un servei',
  '¿Con quién?': 'Amb qui?',
  Cualquiera: 'Qualsevol',
  'Elige día y hora': 'Tria dia i hora',
  'Tus datos': 'Les teves dades',
  'Confirma tu reserva': 'Confirma la teva reserva',
  'Inicia sesión para confirmar': 'Inicia sessió per confirmar',
  'Para reservar necesitas una cuenta. Es rápido con Google.':
    'Per reservar necessites un compte. És ràpid amb Google.',
  'o entra con email': 'o entra amb correu',
  'Reservando como': 'Reservant com a',
  '¿No eres tú? Usa otra cuenta': 'No ets tu? Fes servir un altre compte',
  '¿Es la cuenta de': 'És el compte de',
  'No, usar otra cuenta': 'No, fes servir un altre compte',
  'Completa los datos que faltan para reservar': 'Completa les dades que falten per reservar',
  'Correo (opcional)': 'Correu (opcional)',
  'Te enviaremos la confirmación y un recordatorio': 'Hi enviarem la confirmació i un recordatori',
  'Por si el salón necesita contactarte': 'Per si el saló necessita contactar-te',
  'Confirmar la reserva': 'Confirma la reserva',
  'Reservando…': 'Reservant…',
  'No hay horas disponibles': 'No hi ha hores disponibles',
  '¡Reserva confirmada!': 'Reserva confirmada!',
  'Guarda este enlace para ver o cancelar tu cita':
    'Guarda aquest enllaç per veure o cancel·lar la teva cita',
  'Esta hora ya no está disponible': 'Aquesta hora ja no està disponible',
  Reserva: 'Reserva',
  con: 'amb',
  'Tu cita': 'La teva cita',
  'Cancelar la reserva': 'Cancel·la la reserva',
  '¿Seguro que quieres cancelar la cita?': 'Segur que vols cancel·lar la cita?',
  'Sí, cancelar': 'Sí, cancel·la',
  'No, volver': 'No, torna',
  'Esta cita ya ha pasado': 'Aquesta cita ja ha passat',
  'Cita cancelada': 'Cita cancel·lada',
  'No hemos encontrado esta reserva': 'No hem trobat aquesta reserva',
  'No hemos encontrado esta página': 'No hem trobat aquesta pàgina',
  'Volver a Korttes': 'Tornar a Korttes',
  'Reserva otra hora': 'Reserva una altra hora',
  o: 'o',
  'Activa tu cuenta': 'Activa el teu compte',
  'Reactiva la suscripción': 'Reactiva la subscripció',
  'Un último paso: activa la suscripción para empezar a recibir reservas.':
    'Un últim pas: activa la subscripció per començar a rebre reserves.',
  'Sin permanencia. Cancela cuando quieras.': 'Sense permanència. Cancel·la quan vulguis.',
  'Reservas online ilimitadas': 'Reserves online il·limitades',
  'Peluqueros y servicios ilimitados': 'Peluquers i serveis il·limitats',
  'Agenda y recordatorios automáticos': 'Agenda i recordatoris automàtics',
  'Tu enlace público para reservar': 'El teu enllaç públic per reservar',
  Pagar: 'Pagar',
  '¡Suscripción activada!': 'Subscripció activada!',
  Suscripción: 'Subscripció',
  '/mes': '/mes',
  'Peluqueros y reservas ilimitados, recordatorios incluidos':
    'Peluqueros i reserves il·limitats, recordatoris inclosos',
  Activa: 'Activa',
  'Pago pendiente': 'Pagament pendent',
  'Sin suscripción': 'Sense subscripció',
  Suscríbete: 'Subscriu-te',
  'Actualizar el pago': 'Actualitza el pagament',
  'Cancelar la suscripción': 'Cancel·la la subscripció',
  'Gestionar pago y facturas': 'Gestiona el pagament i les factures',
  'No se ha podido abrir la gestión del pago': 'No s’ha pogut obrir la gestió del pagament',
  'La renovación está cancelada. Mantendrás el acceso hasta el final del periodo.':
    'La renovació està cancel·lada. Mantindràs l’accés fins al final del període.',
  '¿Seguro que quieres cancelar la suscripción?': 'Segur que vols cancel·lar la subscripció?',
  'Suscripción cancelada': 'Subscripció cancel·lada',
  'Próximo cobro': 'Pròxim cobrament',
  'Acceso hasta el': 'Accés fins al',
  'Pago recibido, activando la suscripción…': 'Pagament rebut, activant la subscripció…',
  'El pago no se ha completado': 'El pagament no s’ha completat',
  '¿Has olvidado tu contraseña?': 'Has oblidat la contrasenya?',
  'Recupera tu contraseña': 'Recupera la teva contrasenya',
  'Revisa tu correo': 'Revisa el teu correu',
  'Si existe una cuenta con ese correo, recibirás un enlace para cambiar la contraseña.':
    'Si existeix un compte amb aquest correu, rebràs un enllaç per canviar la contrasenya.',
  'No se ha podido enviar el enlace': 'No s’ha pogut enviar l’enllaç',
  'Enviar enlace': 'Envia l’enllaç',
  'Volver a iniciar sesión': 'Torna a iniciar sessió',
  'Nueva contraseña': 'Contrasenya nova',
  'Contraseña nueva': 'Contrasenya nova',
  'Repite la contraseña': 'Repeteix la contrasenya',
  'Guardar contraseña': 'Desa la contrasenya',
  'Abre esta pantalla desde el enlace recibido por correo.':
    'Obre aquesta pantalla des de l’enllaç rebut per correu.',
  'Las contraseñas no coinciden o son demasiado cortas':
    'Les contrasenyes no coincideixen o són massa curtes',
  'No se ha podido cambiar la contraseña': 'No s’ha pogut canviar la contrasenya',
  'Contraseña actualizada': 'Contrasenya actualitzada',
  'Enviando…': 'Enviant…',
  'No se ha podido iniciar el pago': 'No s’ha pogut iniciar el pagament',
  'Los pagos aún no están configurados': 'Els pagaments encara no estan configurats',
  'Redirigiendo…': 'Redirigint…',
  'Mis citas': 'Les meves cites',
  'Mis reservas': 'Les meves reserves',
  'Puedes gestionar esta cita desde Mis reservas':
    'Pots gestionar aquesta cita des de Les meves reserves',
  'Gestionar en Mis reservas': 'Gestionar a Les meves reserves',
  'Antelación mínima para cancelar': 'Antelació mínima per cancel·lar',
  'Pasado este límite, el cliente deberá contactar directamente con el negocio.':
    'Passat aquest límit, el client haurà de contactar directament amb el negoci.',
  'Horas de antelación': 'Hores d’antelació',
  'horas antes': 'hores abans',
  'Permitir que el cliente mueva su cita': 'Permetre que el client mogui la seva cita',
  'Solo podrá elegir un hueco disponible antes del límite de cancelación.':
    'Només podrà triar un buit disponible abans del límit de cancel·lació.',
  'Reglas del profesional': 'Regles del professional',
  'Deja un campo vacío para usar la configuración general del negocio.':
    'Deixa un camp buit per utilitzar la configuració general del negoci.',
  'Cancelar con antelación': 'Cancel·lar amb antelació',
  'Reservar con antelación': 'Reservar amb antelació',
  horas: 'hores',
  días: 'dies',
  'Citas por cliente y día': 'Cites per client i dia',
  máximo: 'màxim',
  'Avisar de nuevas reservas': 'Avisar de noves reserves',
  'Avisar de cancelaciones': 'Avisar de cancel·lacions',
  'Cita reprogramada': 'Cita reprogramada',
  'Ya ha pasado el límite para cancelar online': 'Ja ha passat el límit per cancel·lar en línia',
  'Elige otro hueco': 'Tria un altre buit',
  Calendario: 'Calendari',
  Contactar: 'Contactar',
  'El plazo de cambios online ha terminado. Contacta con el negocio.':
    'El termini de canvis en línia ha acabat. Contacta amb el negoci.',
  Motivo: 'Motiu',
  'Cancelar cita': 'Cancel·lar cita',
  Cerrar: 'Tancar',
  '¿Por qué cancelas?': 'Per què cancel·les?',
  'Me ha surgido un imprevisto': 'M’ha sorgit un imprevist',
  'Quiero cambiar la fecha': 'Vull canviar la data',
  'Ya no necesito el servicio': 'Ja no necessito el servei',
  'Otro motivo': 'Un altre motiu',
  'Cancelando…': 'Cancel·lant…',
  'Confirmar cancelación': 'Confirmar cancel·lació',
  'Ese hueco acaba de ocuparse': 'Aquest buit s’acaba d’ocupar',
  'Ya ha pasado el límite para hacer cambios online':
    'Ja ha passat el límit per fer canvis en línia',
  'Has alcanzado el límite diario con este profesional':
    'Has arribat al límit diari amb aquest professional',
  'No se ha podido mover la cita': 'No s’ha pogut moure la cita',
  'No se puede mover esta cita': 'No es pot moure aquesta cita',
  'Puede que haya pasado el límite de cambios o que la cita ya no esté activa.':
    'Pot ser que hagi passat el límit de canvis o que la cita ja no estigui activa.',
  'Volver a mis reservas': 'Tornar a les meves reserves',
  'Tu nueva cita': 'La teva nova cita',
  'Elige el día': 'Tria el dia',
  '1 profesional tiene huecos este día': '1 professional té buits aquest dia',
  '{n} profesionales tienen huecos este día': '{n} professionals tenen buits aquest dia',
  'Otra fecha': 'Una altra data',
  'Elige profesional': 'Tria professional',
  'No hay profesionales disponibles este día': 'No hi ha professionals disponibles aquest dia',
  'Elige la hora': 'Tria l’hora',
  'Primero elige quién te atenderá.': 'Primer tria qui t’atendrà.',
  'No quedan horas con este profesional': 'No queden hores amb aquest professional',
  'Ya estabas en la lista de espera': 'Ja eres a la llista d’espera',
  'Te avisaremos cuando se libere un hueco': 'T’avisarem quan s’alliberi un buit',
  'Se acaba de liberar un hueco': 'S’acaba d’alliberar un buit',
  'Ya tienes demasiadas alertas activas': 'Ja tens massa alertes actives',
  'No se ha podido añadir a la lista de espera': 'No s’ha pogut afegir a la llista d’espera',
  'Apúntate y te avisaremos por Push si alguien cancela.':
    'Apunta-t’hi i t’avisarem per Push si algú cancel·la.',
  'Avisarme si se libera un hueco': 'Avisa’m si s’allibera un buit',
  'Inicia sesión para apuntarte': 'Inicia sessió per apuntar-t’hi',
  'Ver mi lista de espera': 'Veure la meva llista d’espera',
  'Activa los avisos para que podamos notificártelo':
    'Activa els avisos perquè puguem notificar-t’ho',
  'El hueco no se reserva automáticamente; será para quien confirme primero.':
    'El buit no es reserva automàticament; serà per a qui confirmi primer.',
  'Lista de espera': 'Llista d’espera',
  'Alerta eliminada': 'Alerta eliminada',
  Salir: 'Sortir',
  'Hay un hueco disponible': 'Hi ha un buit disponible',
  'Te avisaremos si alguien cancela': 'T’avisarem si algú cancel·la',
  'El hueco será para quien confirme primero.': 'El buit serà per a qui confirmi primer.',
  'Ver huecos ahora': 'Veure buits ara',
  'Confirmar nueva hora': 'Confirmar nova hora',
  'Tu cita actual se mantiene hasta que confirmes el cambio.':
    'La teva cita actual es manté fins que confirmis el canvi.',
  'Accede a tus reservas': 'Accedeix a les teves reserves',
  'Guarda y gestiona tus citas': 'Guarda i gestiona les teves cites',
  '¿Ya has reservado antes?': 'Ja has reservat abans?',
  'Aún no tienes ninguna cita': 'Encara no tens cap cita',
  Próximas: 'Properes',
  Anteriores: 'Anteriors',
  'Guarda tus citas': 'Guarda les teves cites',
  'Con una cuenta verás y gestionarás todas tus reservas':
    'Amb un compte veuràs i gestionaràs totes les teves reserves',
  'Continuar con Google': 'Continua amb Google',
  'Código de descuento': 'Codi de descompte',
  Aplicar: 'Aplicar',
  'Código aplicado': 'Codi aplicat',
  'Código no válido': 'Codi no vàlid',
  meses: 'mesos',
  'para siempre': 'per sempre',
  'Instala korttes': 'Instal·la korttes',
  'Reserva más rápido desde tu pantalla de inicio':
    'Reserva més ràpid des de la teva pantalla d’inici',
  Instalar: 'Instal·la',
  'Ver los pasos': 'Veure els passos',
  'Te enseñamos dónde pulsar, paso a paso': 'T’ensenyem on has de prémer, pas a pas',
  'Ahora no': 'Ara no',
  'Instálala en tu iPhone': 'Instal·la-la al teu iPhone',
  'Instalar Korttes en tu iPhone': 'Instal·lar Korttes al teu iPhone',
  'Para recibir avisos en iPhone, primero instala Korttes. Te guiamos paso a paso.':
    'Per rebre avisos a l’iPhone, primer instal·la Korttes. Et guiem pas a pas.',
  'Guía de instalación': 'Guia d’instal·lació',
  'Instalar Korttes': 'Instal·lar Korttes',
  'Instalar la app': 'Instal·lar l’app',
  'Cuatro toques y listo': 'Quatre tocs i llest',
  'Cinco pasos y listo': 'Cinc passos i llest',
  'Tu app, a un toque': 'La teva app, a un toc',
  'Hazlo una sola vez. No necesitas buscarla en App Store.':
    'Fes-ho una sola vegada. No cal que la busquis a l’App Store.',
  'No ocupa casi espacio y podrás abrirla como cualquier otra app.':
    'Gairebé no ocupa espai i podràs obrir-la com qualsevol altra app.',
  'Abre esta página en Safari': 'Obre aquesta pàgina a Safari',
  'Abre el menú (••• o Compartir) y elige «Abrir en Safari».':
    'Obre el menú (••• o Compartir) i tria «Obre a Safari».',
  'Pulsa el botón Compartir': 'Prem el botó Compartir',
  'Es el cuadrado con una flecha hacia arriba. Suele estar en la barra inferior de Safari.':
    'És el quadrat amb una fletxa cap amunt. Normalment és a la barra inferior de Safari.',
  'Busca «Añadir a pantalla de inicio»': 'Busca «Afegeix a la pantalla d’inici»',
  'Desliza el menú hacia arriba si no aparece a primera vista.':
    'Fes lliscar el menú cap amunt si no apareix a primera vista.',
  'Confirma con «Añadir»': 'Confirma amb «Afegeix»',
  'Está arriba a la derecha. No necesitas cambiar el nombre.':
    'És a dalt a la dreta. No cal que canviïs el nom.',
  'Abre Korttes desde su nuevo icono': 'Obre Korttes des de la seva icona nova',
  'Busca el icono negro con la k verde. Entra y vuelve a Ajustes para activar las notificaciones.':
    'Busca la icona negra amb la k verda. Entra-hi i torna a Configuració per activar les notificacions.',
  'Pulsa «Instalar ahora»': 'Prem «Instal·la ara»',
  'Abre el menú del navegador': 'Obre el menú del navegador',
  'Se abrirá la confirmación de tu navegador.': 'S’obrirà la confirmació del navegador.',
  'Pulsa ⋮ y busca «Instalar aplicación» o «Añadir a pantalla de inicio».':
    'Prem ⋮ i busca «Instal·la l’aplicació» o «Afegeix a la pantalla d’inici».',
  'Confirma la instalación': 'Confirma la instal·lació',
  'Pulsa «Instalar» cuando te lo pregunte el navegador.':
    'Prem «Instal·la» quan t’ho pregunti el navegador.',
  'Busca el icono de Korttes': 'Busca la icona de Korttes',
  'Aparecerá junto al resto de tus aplicaciones.':
    'Apareixerà al costat de la resta de les teves aplicacions.',
  'Ya sé cómo hacerlo': 'Ja sé com fer-ho',
  'Instalar ahora': 'Instal·la ara',
  'Al terminar, abre Korttes desde el icono nuevo, no desde Safari.':
    'Quan acabis, obre Korttes des de la icona nova, no des de Safari.',
  Pulsa: 'Prem',
  'y elige «Añadir a pantalla de inicio»': 'i tria «Afegeix a la pantalla d’inici»',
  'Abre korttes en Safari para instalarla': 'Obre korttes a Safari per instal·lar-la',
  'y elige «Abrir en Safari»': 'i tria «Obre a Safari»',
  Entendido: 'Entesos',
  'Cargando…': 'Carregant…',
  'Ha habido un error': 'Hi ha hagut un error',
  'Vuelve a intentarlo': 'Torna-ho a provar',
  min: 'min',
};

/**
 * Module-level dictionaries and current-language state. This file has NO React
 * exports (no component, no hook), so editing it never breaks Fast Refresh —
 * the Provider/hook live in i18n.tsx and keep `currentLang` in sync through the
 * setter below.
 */
export const DICTS: Record<Lang, Record<string, string>> = { ca: CA, es: ES };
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
