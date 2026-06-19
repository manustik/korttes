# Pagos / suscripciones — korttes

_Junio 2026._

## Decisiones

- **Pasarela: Redsys** (Stripe no opera en Andorra). El TPV virtual va vía banco
  andorrano — **Crèdit Andorrà administra Redsys** sobre su infraestructura.
- **Quién factura: nodecodex** (empresa andorrana ya constituida). Las
  suscripciones se cobran y facturan a través de ella → no hace falta alta de
  autónomo personal.
- **Modelo de cobro**: suscripción mensual recurrente al salón (no se procesan
  los pagos de los clientes finales, que pagan en el salón). Cobro al
  suscribirse, sin trial (validar cobrando).

## Cómo funciona (implementado)

1. **Alta de suscripción**: el salón pulsa "Subscriu-te" → la API crea un pago
   pendiente y devuelve un formulario Redsys firmado → el salón introduce la
   tarjeta en la **página alojada de Redsys** (PCI; nunca tocamos la tarjeta).
   Se pide **tokenización COF** (`DS_MERCHANT_IDENTIFIER=REQUIRED`, `COF_INI=S`,
   `COF_TYPE=R`) para poder cobrar después sin el cliente.
2. **Notificación servidor-a-servidor** (`POST /api/v1/redsys/notification`):
   verificamos la firma, y si el pago es correcto guardamos el **token de
   tarjeta** + marcamos la suscripción `active` con `current_period_end = +1
   mes`. Esta notificación —no la URL de retorno— es la fuente de verdad.
3. **Cobro recurrente mensual**: un loop in-process (cada hora) busca
   suscripciones `active` con `current_period_end` vencido, las reclama de forma
   atómica (anti doble-cobro) y cobra con `restTrataPeticion` usando el token
   (merchant-initiated, sin interacción). Éxito → extiende +1 mes; fallo →
   `past_due`.
4. **Cancelación**: `canceled`, mantiene acceso hasta fin de periodo pagado.

Toda la lógica vive en `apps/api/src/lib/redsys.ts` (wrapper de `redsys-easy`),
`apps/api/src/lib/billing.ts` (loop + cobro) y `apps/api/src/routes/billing.ts`
(endpoints admin + notificación). Estado de suscripción y token en la tabla
`salons`; historial en `payments`.

## Configuración (.env)

```
REDSYS_ENV=sandbox|production
REDSYS_MERCHANT_CODE=REDACTED
REDSYS_TERMINAL=REDACTED
REDSYS_SECRET_KEY=REDACTED
SUBSCRIPTION_PRICE_CENTS=999   # 9,99€ fundador / 1499 = 14,99€
```

Sin `REDSYS_MERCHANT_CODE`/`REDSYS_SECRET_KEY` → **billing desactivado** (los
endpoints devuelven 503). El `.env.example` trae las **credenciales públicas de
sandbox** de Redsys para probar el flujo antes de tener el TPV real.

## Estado de pruebas

- ✅ Generación del formulario de alta firmado (sandbox, con COF).
- ✅ Handler de notificación: firma válida → activa suscripción + guarda token +
  registra pago; firma manipulada → 400.
- ⏳ Pendiente de credenciales reales / túnel público: pago real en la página
  alojada (la notificación S2S no llega a `localhost`) y cobro recurrente real
  con `restTrataPeticion` (necesita un token de un pago completado).

## Pasos para producción

1. nodecodex contrata el **TPV virtual con Crèdit Andorrà** (con permisos de
   **tokenización / pago por referencia** para recurrentes).
2. Poner `REDSYS_ENV=production` + credenciales reales en `.env`.
3. La URL de notificación debe ser **pública** (no localhost).
