# Canales de notificación — análisis y decisión

_Junio 2026._

## Decisión actual: email (Resend)

Confirmación de reserva + recordatorio 24h antes **por email vía Resend**.
Email obligatorio en el wizard de reserva. Coste ~0€ (free tier 3.000
emails/mes). Implementado en `apps/api/src/lib/email.ts` + loop de recordatorios
en `apps/api/src/lib/reminders.ts`.

**Por qué email para el MVP:** coste 0, ya funciona, y suficiente para validar
si los salones pagan por reservas online (que es la incógnita real). No se debe
bloquear el lanzamiento optimizando el canal antes de tener clientes.

## Comparativa de canales (coste por mensaje)

| Canal | Coste/mensaje | Salón medio (250 reservas/mes, 2 msg c/u) | Notas |
|-------|---------------|--------------------------------------------|-------|
| **Email** (Resend) | ~0€ | ~0€ | Menor tasa de apertura; suficiente para validar |
| **WhatsApp Cloud API** (oficial, utility) | 0,0166€ | ~4€/mes | 5× más barato que SMS, mejor apertura en ES, permite botón |
| **WhatsApp Evolution** (self-hosted, no oficial) | ~0€ | ~0€ | Riesgo de baneo del número del salón; no apto para vender |
| **SMS proveedor español** (LabsMobile, 402T...) | ~0,045€ | ~11€/mes | Rutas directas |
| **SMS Twilio** | ~0,081€ | ~20€/mes | Premium; alias alfanumérico "KORTTES" (sin número) |
| **Push nativo** (Capacitor) | 0€ | 0€ | Endgame; sólo clientes con app instalada + cuenta |

## El coste es un problema de pricing, no de canal

La clave: **¿el aviso es coste tuyo o del salón?** Si va en cuota plana y lo
pagas tú, cualquier canal de pago "es caro". Si se trata como coste repercutido
(como Booksy, que incluye X SMS y cobra el exceso), el problema desaparece.

Cuenta al revés: ticket medio **45€**. Un recordatorio que evite **un solo
no-show al mes** ya paga ~250 mensajes de WhatsApp o ~50 SMS. No vendes
"mensajitos", vendes "menos sillas vacías".

## Orden recomendado cuando se añada canal de pago

1. **WhatsApp Cloud API oficial** gana sobre SMS: más barato (0,017€ vs
   0,045-0,08€), mejor UX y más apertura en España. **Un solo número de
   WhatsApp Business para toda la plataforma**; el texto identifica al salón.
   La fricción de Meta (verificación, plantillas) es un trámite único.
2. **Push nativo con Capacitor**: gratis e ilimitado, lo que usan Booksy/Fresha.
   Canal principal para clientes con la app; email/WhatsApp de fallback.

Modelo: ofrecer el canal premium como **add-on de pago** o con cupo incluido por
plan, para repercutir el coste y no comerlo en la cuota plana.

## Notas de implementación (ya en el código, para el futuro)

- **SMS** (`apps/api/src/lib/sms.ts`): módulo Twilio con alias alfanumérico
  "KORTTES" (sin comprar número). Listo pero **sin usar**. Detalles:
  - Andorra no exige registro del alias; **España exige registrar el alias en
    la CNMC** (vía consola Twilio) desde 2026-06-07.
  - Sanitizador GSM-7 (`gsmSanitize`): caracteres como `á í ó ú ·` fuerzan
    UCS-2 y bajan el segmento de 160 a 70 chars (coste ×2-3). Se transliteran.
- El loop de recordatorios es **agnóstico del canal**: cambiar de email a
  WhatsApp/SMS es sustituir la función de envío, no tocar la lógica.
