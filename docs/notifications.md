# Notificaciones — Web Push

_Agosto de 2026._

## Decisión actual

korttes usa **Web Push estándar con VAPID**. No depende de Firebase/FCM como
integración de aplicación, no usa SMS y no tiene coste por mensaje.

Funciona en:

- Chrome, Edge, Firefox y navegadores compatibles.
- Android desde el navegador o la PWA.
- iPhone con iOS 16.4 o posterior cuando korttes está instalada en la pantalla
  de inicio. Safari normal no concede Web Push a una web que no está instalada.

Un usuario puede registrar varios dispositivos. Las suscripciones que el
servicio Push devuelve como caducadas (`404`/`410`) se eliminan automáticamente.

## Eventos

- Nueva reserva: aviso inmediato al propietario y al trabajador asignado.
- Cancelación: aviso inmediato a la otra parte.
- Recordatorio de cita: aviso al cliente aproximadamente 24 horas antes.

La app nunca hace depender una reserva de que el aviso inmediato se entregue.

## Recordatorios persistentes

El estado vive en PostgreSQL, dentro de cada reserva:

- `reminder_status`: `pending`, `sending`, `sent`, `failed`, `skipped` o
  `cancelled`.
- `reminder_attempts`, `reminder_next_attempt_at` y `reminder_last_error`.
- `reminder_claimed_at`: bloqueo temporal para impedir dobles envíos.
- `reminder_sent_at`: fecha de entrega correcta.

La API busca cada minuto citas confirmadas que empiezan entre 2 y 24 horas. La
reclamación de cada fila es atómica, por lo que dos procesos no pueden enviar el
mismo recordatorio. Un proceso interrumpido puede recuperar el trabajo después
de diez minutos.

Si el cliente aún no tiene Push activado o el proveedor falla, se reintenta con
esperas crecientes (5 min, 15 min, 1 h, 3 h y 6 h), hasta seis intentos. No se
envían recordatorios cuando faltan menos de dos horas para la cita. Al mover una
cita se reinicia el estado; al cancelarla se invalida el recordatorio.

El panel de superadministración muestra envíos de los últimos 30 días,
reintentos, clientes sin suscripción Push y recordatorios omitidos.

## Configuración

```dotenv
VAPID_PUBLIC_KEY=...
VAPID_PRIVATE_KEY=...
VAPID_SUBJECT=mailto:contacto-real@example.com
VITE_VAPID_PUBLIC_KEY=...
```

La clave pública debe coincidir en API y build web. La privada solo puede estar
en la API. El `VAPID_SUBJECT` debe ser un contacto real y operativo.

## Posibles canales futuros

Email, WhatsApp oficial o SMS pueden añadirse como fallback de pago, pero no son
necesarios para el lanzamiento inicial. Cualquier canal de pago debe repercutir
su coste y nunca sustituir silenciosamente a Web Push.
