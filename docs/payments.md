# Pagos y suscripciones — korttes

_Agosto de 2026._

## Decisiones

- **Pasarela:** Stripe Billing, usando la cuenta personal del titular de korttes.
- **Producto:** suscripción mensual única de **16,99 €**.
- **Checkout:** página alojada de Stripe; korttes nunca recibe datos de tarjeta.
- **Gestión:** Customer Portal de Stripe para tarjeta, facturas y cancelación.
- **Renovación:** Stripe realiza y reintenta los cobros recurrentes.
- **Fuente de verdad:** webhooks firmados, no la redirección del navegador.

korttes es un proyecto personal del titular residente en Andorra. No pertenece a
Nodecodex y no debe utilizar sus datos fiscales. Antes de emitir facturas reales
deben completarse los datos legales/fiscales del titular y revisar con un asesor
la tributación aplicable a clientes de Andorra y España.

## Flujo implementado

1. El salón crea una sesión de Stripe Checkout en modo `subscription`.
2. Stripe cobra y crea Customer + Subscription.
3. `POST /api/v1/stripe/webhook` verifica la firma sobre el body original.
4. Los eventos sincronizan estado, periodo pagado y facturas en PostgreSQL.
5. El acceso solo se activa para el producto y precio exclusivos de korttes.
6. Los IDs de evento se registran para procesar los reintentos una sola vez.
7. Una cancelación conserva el acceso hasta el final del periodo pagado.
8. La eliminación de cuenta es una acción distinta: elimina el Customer de
   Stripe, cancela inmediatamente cualquier suscripción y borra el método de
   pago reutilizable. Stripe conserva las facturas exigidas legalmente.

Eventos configurados:

- `checkout.session.completed`
- `customer.subscription.created`
- `customer.subscription.updated`
- `customer.subscription.deleted`
- `invoice.paid`
- `invoice.payment_failed`

## Descuentos y referidos

Los códigos internos de korttes generan cupones de Stripe restringidos al
producto de korttes. Admiten primera factura, varios meses o duración indefinida.

Cuando una peluquería referida paga por primera vez, el referente recibe un
cupón de Stripe del 100% para su siguiente factura. La recompensa es idempotente:
cada peluquería referida solo puede conceder un mes.

## Variables de producción

```dotenv
STRIPE_SECRET_KEY=sk_live_...
STRIPE_WEBHOOK_SECRET=whsec_...
STRIPE_PRODUCT_ID=prod_...
STRIPE_PRICE_ID=price_...
STRIPE_PORTAL_CONFIGURATION_ID=bpc_...
BILLING_MOCK=false
SUBSCRIPTION_PRICE_CENTS=1699
```

La cuenta de Stripe puede compartirse con MatNotes, pero korttes usa su propio
Product, Price, descriptor `KORTTES`, identidad visual de Checkout, configuración
de Customer Portal y endpoint de webhook para impedir mezclar suscripciones.

La configuración de Portal de korttes enlaza a sus propios términos y política
de privacidad. No se debe reutilizar la configuración predeterminada de MatNotes.
