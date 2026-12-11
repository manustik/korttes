// Legal documents for korttes. Castellano-first with a Catalan translation.

export type LegalSection = { h: string; p: string[] };
export type LegalDoc = { title: string; updated: string; intro?: string; sections: LegalSection[] };
export type LegalKey = 'privacy' | 'terms' | 'cookies' | 'notice';

/** URL slug ↔ document key. Slugs are stable (linked from registration/footer). */
export const LEGAL_SLUGS: Record<string, LegalKey> = {
  privacidad: 'privacy',
  terminos: 'terms',
  cookies: 'cookies',
  'aviso-legal': 'notice',
};

const UPDATED = '2026-08-22';

// Legal owner details are deployment-specific and must not be committed to
// the public repository. Provide them at build time:
//   VITE_LEGAL_OWNER, VITE_LEGAL_OWNER_LONG, VITE_LEGAL_CONTACT
const OWNER = import.meta.env.VITE_LEGAL_OWNER || 'Titular del servicio';
const OWNER_LONG = import.meta.env.VITE_LEGAL_OWNER_LONG || OWNER;
const CONTACT = import.meta.env.VITE_LEGAL_CONTACT || 'contacto@korttes.com';

export const LEGAL: Record<LegalKey, Record<'es' | 'ca', LegalDoc>> = {
  privacy: {
    es: {
      title: 'Política de privacidad',
      updated: UPDATED,
      intro: `En ${OWNER} nos tomamos en serio tu privacidad. Esta política explica qué datos tratamos cuando usas korttes, con qué finalidad y qué derechos tienes.`,
      sections: [
        {
          h: '1. Responsable del tratamiento',
          p: [
            `El responsable es ${OWNER_LONG}, titular de la plataforma korttes.`,
            `Para cualquier cuestión sobre tus datos puedes escribir a ${CONTACT}.`,
          ],
        },
        {
          h: '2. Qué datos tratamos',
          p: [
            'De los profesionales y salones: correo electrónico, nombre del salón, datos de contacto, datos de facturación y datos de uso del servicio.',
            'De los clientes que reservan: nombre, teléfono, correo (opcional) y el historial de sus reservas.',
            'Datos técnicos mínimos necesarios para prestar el servicio (identificadores de sesión, idioma).',
          ],
        },
        {
          h: '3. Finalidad y base legal',
          p: [
            'Prestar el servicio de reservas y gestión de agenda (ejecución del contrato).',
            'Enviar avisos y recordatorios de citas (consentimiento e interés legítimo en la prestación del servicio).',
            'Gestionar la suscripción y los pagos (obligación contractual y legal).',
            'Prevenir el abuso de la plataforma, como las ausencias reiteradas (interés legítimo).',
          ],
        },
        {
          h: '4. Encargados del tratamiento',
          p: [
            'Para prestar el servicio usamos Hetzner (infraestructura de la aplicación), Supabase (base de datos, autenticación y almacenamiento) y Stripe (procesamiento de pagos y facturación).',
            'Estos proveedores pueden alojar datos en la Unión Europea. No vendemos tus datos a terceros.',
          ],
        },
        {
          h: '5. Conservación',
          p: [
            'Conservamos los datos mientras la cuenta esté activa y, después, el tiempo necesario para cumplir obligaciones legales y contables.',
            'Puedes solicitar la supresión de tu cuenta y datos en cualquier momento.',
          ],
        },
        {
          h: '6. Tus derechos',
          p: [
            'Puedes ejercer tus derechos de acceso, rectificación, supresión, oposición, limitación y portabilidad escribiendo a ' +
              CONTACT +
              '.',
            'Puedes presentar una reclamación ante la Agencia Española de Protección de Datos (AEPD).',
          ],
        },
        {
          h: '7. Seguridad',
          p: [
            'Aplicamos medidas técnicas y organizativas razonables para proteger tus datos. El acceso a la base de datos está restringido y las contraseñas nunca se almacenan en claro.',
          ],
        },
        {
          h: '8. Cambios',
          p: [
            'Podemos actualizar esta política. Publicaremos la versión vigente en esta página con su fecha de actualización.',
          ],
        },
      ],
    },
    ca: {
      title: 'Política de privacitat',
      updated: UPDATED,
      intro: `A ${OWNER} ens prenem seriosament la teva privacitat. Aquesta política explica quines dades tractem quan fas servir korttes, amb quina finalitat i quins drets tens.`,
      sections: [
        {
          h: '1. Responsable del tractament',
          p: [
            `El responsable és ${OWNER_LONG}, titular de la plataforma korttes.`,
            `Per a qualsevol qüestió sobre les teves dades pots escriure a ${CONTACT}.`,
          ],
        },
        {
          h: '2. Quines dades tractem',
          p: [
            'Dels professionals i salons: correu electrònic, nom del saló, dades de contacte, dades de facturació i dades d’ús del servei.',
            'Dels clients que reserven: nom, telèfon, correu (opcional) i l’historial de les seves reserves.',
            'Dades tècniques mínimes necessàries per prestar el servei (identificadors de sessió, idioma).',
          ],
        },
        {
          h: '3. Finalitat i base legal',
          p: [
            'Prestar el servei de reserves i gestió d’agenda (execució del contracte).',
            'Enviar avisos i recordatoris de cites (consentiment i interès legítim en la prestació del servei).',
            'Gestionar la subscripció i els pagaments (obligació contractual i legal).',
            'Prevenir l’abús de la plataforma, com les absències reiterades (interès legítim).',
          ],
        },
        {
          h: '4. Encarregats del tractament',
          p: [
            'Per prestar el servei fem servir Hetzner (infraestructura de l’aplicació), Supabase (base de dades, autenticació i emmagatzematge) i Stripe (processament de pagaments i facturació).',
            'Aquests proveïdors poden allotjar dades a la Unió Europea. No venem les teves dades a tercers.',
          ],
        },
        {
          h: '5. Conservació',
          p: [
            'Conservem les dades mentre el compte estigui actiu i, després, el temps necessari per complir obligacions legals i comptables.',
            'Pots sol·licitar la supressió del teu compte i dades en qualsevol moment.',
          ],
        },
        {
          h: '6. Els teus drets',
          p: [
            'Pots exercir els drets d’accés, rectificació, supressió, oposició, limitació i portabilitat escrivint a ' +
              CONTACT +
              '.',
            'Pots presentar una reclamació davant l’Agència Espanyola de Protecció de Dades (AEPD).',
          ],
        },
        {
          h: '7. Seguretat',
          p: [
            'Apliquem mesures tècniques i organitzatives raonables per protegir les teves dades. L’accés a la base de dades està restringit i les contrasenyes mai s’emmagatzemen en clar.',
          ],
        },
        {
          h: '8. Canvis',
          p: [
            'Podem actualitzar aquesta política. Publicarem la versió vigent en aquesta pàgina amb la seva data d’actualització.',
          ],
        },
      ],
    },
  },
  terms: {
    es: {
      title: 'Términos y condiciones',
      updated: UPDATED,
      intro: `Estas condiciones regulan el uso de korttes, la plataforma de reservas operada por ${OWNER}. Al crear una cuenta aceptas estos términos.`,
      sections: [
        {
          h: '1. Objeto',
          p: [
            'korttes es una herramienta que permite a las peluquerías gestionar su agenda y recibir reservas online, y a los clientes reservar cita.',
          ],
        },
        {
          h: '2. Cuenta y registro',
          p: [
            'Para usar korttes debes crear una cuenta con datos veraces y mantenerlos actualizados.',
            'Eres responsable de la confidencialidad de tus credenciales y de la actividad de tu cuenta.',
          ],
        },
        {
          h: '3. Suscripción y pagos',
          p: [
            'El plan Gratis permite usar el panel sin tarjeta con un profesional y hasta 30 citas por mes natural, según la zona horaria del salón. Se cuentan las citas confirmadas, realizadas y las ausencias; las canceladas no consumen cupo. Se cuentan en el mes de la cita, independientemente de cuándo se cree.',
            'Korttes Pro ofrece equipo, citas ilimitadas y funciones avanzadas por 16,99 € al mes, impuestos incluidos. Los perfiles de cliente y trabajador no requieren una suscripción propia.',
            'La suscripción se renueva automáticamente por periodos mensuales hasta que la canceles. Puedes cancelar en cualquier momento; el acceso se mantiene hasta el final del periodo ya pagado.',
            'Al finalizar Pro vuelves a Gratis y se conservan tus datos, historial y citas existentes. Podrás elegir un profesional para las nuevas reservas. Si ya superas el cupo de un mes, podrás gestionar las citas existentes, pero no añadir más hasta liberar cupo o reactivar Pro.',
            'Salvo obligación legal, los importes ya cobrados no son reembolsables de forma proporcional.',
          ],
        },
        {
          h: '4. Relación entre salón y cliente',
          p: [
            `korttes es un intermediario tecnológico: la prestación del servicio de peluquería y la relación con el cliente corresponden exclusivamente al salón. ${OWNER} no es parte de esa relación.`,
          ],
        },
        {
          h: '5. Uso aceptable',
          p: [
            'No puedes usar korttes para fines ilícitos, ni intentar dañar, sobrecargar o acceder sin autorización a la plataforma o a datos de terceros.',
          ],
        },
        {
          h: '6. Disponibilidad y garantías',
          p: [
            'Hacemos esfuerzos razonables para mantener el servicio disponible, pero se presta "tal cual", sin garantía de funcionamiento ininterrumpido.',
            'En la medida permitida por la ley, nuestra responsabilidad se limita a los importes pagados por la suscripción en los últimos doce meses.',
          ],
        },
        {
          h: '7. Suspensión y baja',
          p: [
            'Podemos suspender o cancelar cuentas que incumplan estas condiciones. Tú puedes darte de baja en cualquier momento.',
          ],
        },
        {
          h: '8. Ley aplicable',
          p: [
            'Estas condiciones se rigen por la legislación española y se someten a los tribunales que resulten competentes, sin perjuicio de las normas imperativas de protección de consumidores y usuarios.',
            `Para cualquier consulta: ${CONTACT}.`,
          ],
        },
      ],
    },
    ca: {
      title: 'Termes i condicions',
      updated: UPDATED,
      intro: `Aquestes condicions regulen l’ús de korttes, la plataforma de reserves operada per ${OWNER}. En crear un compte acceptes aquests termes.`,
      sections: [
        {
          h: '1. Objecte',
          p: [
            'korttes és una eina que permet a les perruqueries gestionar la seva agenda i rebre reserves en línia, i als clients reservar cita.',
          ],
        },
        {
          h: '2. Compte i registre',
          p: [
            'Per fer servir korttes has de crear un compte amb dades veraces i mantenir-les actualitzades.',
            'Ets responsable de la confidencialitat de les teves credencials i de l’activitat del teu compte.',
          ],
        },
        {
          h: '3. Subscripció i pagaments',
          p: [
            'El pla Gratis permet utilitzar el panell sense targeta amb un professional i fins a 30 cites per mes natural, segons la zona horària del saló. Es compten les cites confirmades, realitzades i les absències; les cancel·lades no consumeixen quota. Es compten en el mes de la cita, independentment de quan es creï.',
            'Korttes Pro ofereix equip, cites il·limitades i funcions avançades per 16,99 € al mes, impostos inclosos. Els perfils de client i treballador no necessiten una subscripció pròpia.',
            'La subscripció es renova automàticament per períodes mensuals fins que la cancel·lis. Pots cancel·lar en qualsevol moment; l’accés es manté fins al final del període ja pagat.',
            'En finalitzar Pro tornes a Gratis i es conserven les dades, l’historial i les cites existents. Podràs triar un professional per a les noves reserves. Si superes la quota d’un mes, podràs gestionar les cites existents, però no afegir-ne més fins a alliberar quota o reactivar Pro.',
            'Llevat d’obligació legal, els imports ja cobrats no són reemborsables de manera proporcional.',
          ],
        },
        {
          h: '4. Relació entre saló i client',
          p: [
            `korttes és un intermediari tecnològic: la prestació del servei de perruqueria i la relació amb el client corresponen exclusivament al saló. ${OWNER} no és part d’aquesta relació.`,
          ],
        },
        {
          h: '5. Ús acceptable',
          p: [
            'No pots fer servir korttes per a finalitats il·lícites, ni intentar danyar, sobrecarregar o accedir sense autorització a la plataforma o a dades de tercers.',
          ],
        },
        {
          h: '6. Disponibilitat i garanties',
          p: [
            'Fem esforços raonables per mantenir el servei disponible, però es presta "tal qual", sense garantia de funcionament ininterromput.',
            'En la mesura permesa per la llei, la nostra responsabilitat es limita als imports pagats per la subscripció en els últims dotze mesos.',
          ],
        },
        {
          h: '7. Suspensió i baixa',
          p: [
            'Podem suspendre o cancel·lar comptes que incompleixin aquestes condicions. Tu pots donar-te de baixa en qualsevol moment.',
          ],
        },
        {
          h: '8. Llei aplicable',
          p: [
            'Aquestes condicions es regeixen per la legislació espanyola i se sotmeten als tribunals que siguin competents, sens perjudici de les normes imperatives de protecció de consumidors i usuaris.',
            `Per a qualsevol consulta: ${CONTACT}.`,
          ],
        },
      ],
    },
  },
  cookies: {
    es: {
      title: 'Política de cookies',
      updated: UPDATED,
      intro:
        'Esta política explica qué tecnologías de almacenamiento utiliza korttes y para qué sirven.',
      sections: [
        {
          h: '1. Qué utilizamos',
          p: [
            'Korttes utiliza almacenamiento local y tecnologías equivalentes necesarias para mantener la sesión, recordar el idioma, permitir la instalación de la PWA y proteger el funcionamiento de la plataforma.',
            'No utilizamos actualmente cookies publicitarias ni herramientas de analítica de terceros en la landing.',
          ],
        },
        {
          h: '2. Servicios de terceros',
          p: [
            'Al iniciar sesión con Google o completar un pago en Stripe, estos proveedores pueden utilizar sus propias cookies estrictamente necesarias en sus respectivos dominios.',
            'Puedes consultar las políticas de privacidad y cookies de Google y Stripe antes de utilizar esos servicios.',
          ],
        },
        {
          h: '3. Cómo gestionar el almacenamiento',
          p: [
            'Puedes eliminar los datos almacenados por korttes desde la configuración de tu navegador. Si bloqueas el almacenamiento necesario, el inicio de sesión, el idioma o la instalación de la aplicación pueden dejar de funcionar correctamente.',
          ],
        },
        {
          h: '4. Cambios futuros',
          p: [
            'Si incorporamos analítica, publicidad u otras tecnologías no esenciales, actualizaremos esta política y solicitaremos el consentimiento cuando sea legalmente necesario.',
          ],
        },
        {
          h: '5. Contacto',
          p: [`Para cualquier consulta sobre esta política puedes escribir a ${CONTACT}.`],
        },
      ],
    },
    ca: {
      title: 'Política de galetes',
      updated: UPDATED,
      intro:
        'Aquesta política explica quines tecnologies d’emmagatzematge utilitza korttes i per a què serveixen.',
      sections: [
        {
          h: '1. Què utilitzem',
          p: [
            'Korttes utilitza emmagatzematge local i tecnologies equivalents necessàries per mantenir la sessió, recordar l’idioma, permetre la instal·lació de la PWA i protegir el funcionament de la plataforma.',
            'Actualment no utilitzem galetes publicitàries ni eines d’analítica de tercers a la landing.',
          ],
        },
        {
          h: '2. Serveis de tercers',
          p: [
            'En iniciar sessió amb Google o completar un pagament a Stripe, aquests proveïdors poden utilitzar les seves pròpies galetes estrictament necessàries als seus dominis respectius.',
            'Pots consultar les polítiques de privacitat i galetes de Google i Stripe abans d’utilitzar aquests serveis.',
          ],
        },
        {
          h: '3. Com gestionar l’emmagatzematge',
          p: [
            'Pots eliminar les dades emmagatzemades per korttes des de la configuració del navegador. Si bloqueges l’emmagatzematge necessari, l’inici de sessió, l’idioma o la instal·lació de l’aplicació poden deixar de funcionar correctament.',
          ],
        },
        {
          h: '4. Canvis futurs',
          p: [
            'Si incorporem analítica, publicitat o altres tecnologies no essencials, actualitzarem aquesta política i sol·licitarem el consentiment quan sigui legalment necessari.',
          ],
        },
        {
          h: '5. Contacte',
          p: [`Per a qualsevol consulta sobre aquesta política pots escriure a ${CONTACT}.`],
        },
      ],
    },
  },
  notice: {
    es: {
      title: 'Aviso legal',
      updated: UPDATED,
      sections: [
        {
          h: '1. Titular',
          p: [
            `Este sitio y la aplicación korttes son titularidad de ${OWNER_LONG}.`,
            `Contacto: ${CONTACT}.`,
          ],
        },
        {
          h: '2. Objeto',
          p: [
            'korttes ofrece un servicio de reservas y gestión de agenda para peluquerías y barberías.',
          ],
        },
        {
          h: '3. Propiedad intelectual e industrial',
          p: [
            `Los contenidos, marca, logotipos y software de korttes pertenecen a ${OWNER} o a sus licenciantes. Queda prohibida su reproducción sin autorización.`,
          ],
        },
        {
          h: '4. Responsabilidad',
          p: [
            'No nos responsabilizamos del uso que los salones o clientes hagan del servicio ni del contenido que publiquen, sin perjuicio de las obligaciones legales aplicables.',
          ],
        },
        {
          h: '5. Legislación aplicable',
          p: ['Este aviso legal se rige por la legislación española.'],
        },
      ],
    },
    ca: {
      title: 'Avís legal',
      updated: UPDATED,
      sections: [
        {
          h: '1. Titular',
          p: [
            `Aquest lloc i l’aplicació korttes són titularitat de ${OWNER_LONG}.`,
            `Contacte: ${CONTACT}.`,
          ],
        },
        {
          h: '2. Objecte',
          p: [
            'korttes ofereix un servei de reserves i gestió d’agenda per a perruqueries i barberies.',
          ],
        },
        {
          h: '3. Propietat intel·lectual i industrial',
          p: [
            `Els continguts, marca, logotips i programari de korttes pertanyen a ${OWNER} o als seus llicenciants. Queda prohibida la seva reproducció sense autorització.`,
          ],
        },
        {
          h: '4. Responsabilitat',
          p: [
            'No ens responsabilitzem de l’ús que els salons o clients facin del servei ni del contingut que publiquin, sens perjudici de les obligacions legals aplicables.',
          ],
        },
        {
          h: '5. Legislació aplicable',
          p: ['Aquest avís legal es regeix per la legislació espanyola.'],
        },
      ],
    },
  },
};
