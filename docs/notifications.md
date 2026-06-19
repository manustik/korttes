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
| **SMS Afilnet** | ES ~0,04€ · **AD 0,065€** | ~11€/mes (ES) | Proveedor SMS elegido (ver abajo) |
| **SMS Twilio** | ES 0,081€ · AD 0,146€ | ~20€/mes | Premium; el más caro |
| **Push nativo** (Capacitor) | 0€ | 0€ | Endgame; sólo clientes con app instalada + cuenta |

## Proveedor de SMS elegido: Afilnet

La decisión NO la marca el precio a España (todos rondan 0,03-0,04€) sino **el
precio a Andorra**, destino caro porque todos terminan en Andorra Telecom
(operador único) → suelo ~0,065€ para todos.

| Proveedor | España | **Andorra** | Sender ID alfanumérico AD | Cuota |
|-----------|--------|-------------|----------------------------|-------|
| **Afilnet** ✅ | ~0,04€ | **0,065€** | **Sí (confirmado)** | No |
| 360nrs | 0,039€ | 0,068€ | a confirmar | No |
| LabsMobile | 0,037–0,055€ | 0,069€ (0,062€ alto vol.) | Sí (ES) | No |
| SMSPubli | 0,0314€ (a volumen) | no publica | a confirmar | No |
| Twilio | 0,081€ | 0,146€ | Sí | No |

**Afilnet** gana: el más barato a Andorra (0,065€) y el único que **confirma
sender ID alfanumérico para Andorra** con una sola cuenta para ambos países,
API HTTP simple, pago por uso, sin cuota mensual.

Requisitos: **España exige registrar el alias "KORTTES" en la CNMC** (gratis, 1
vez, desde 2026-06-07) con cualquier proveedor; Andorra no.

Alternativa futura si el volumen en Andorra crece: ir **directo a Andorra
Telecom** (su plataforma SMS, desde 5,23€/mes) puede mejorar entrega/precio
allí, pero es solo Andorra → dos integraciones. Un agregador (Afilnet) es más
simple para empezar.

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

## Notas de implementación (ya en el código)

- **SMS** (`apps/api/src/lib/sms.ts`): cliente **Afilnet** (HTTP API
  `class=sms&method=sendsms`) con alias alfanumérico "KORTTES" (sin número).
  Listo pero **sin enchufar al flujo** (la confirmación va por email). Sin
  `AFILNET_USER`/`AFILNET_PASSWORD` → modo log. Para activarlo: crear cuenta en
  Afilnet, poner credenciales en `.env`, y llamar `sendSms(...)` en la ruta
  (hoy se manda email en `routes/public.ts`).
  - Andorra no exige registro del alias; **España exige registrarlo en la CNMC**
    desde 2026-06-07.
  - Sanitizador GSM-7 (`gsmSanitize`): `á í ó ú ·` fuerzan UCS-2 (160→70
    chars/segmento, coste ×2-3); se transliteran para mantener 1 segmento.
  - `to` se envía con prefijo de país sin `+` (formato que pide Afilnet).
- El envío es **agnóstico del canal**: el módulo email y el SMS exponen la misma
  forma; cambiar de canal es sustituir la llamada, no tocar la lógica.
