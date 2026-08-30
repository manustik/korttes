# korttes · Funcionalidades avanzadas implementadas

Estado funcional tras la ampliación de reservas, CRM, equipo y operaciones. Este
documento separa claramente lo que gestiona korttes de lo que solo se registra como
información del establecimiento.

## Reservas y servicios

- Intervalos de agenda y duración en múltiplos de **5 minutos**.
- Servicios ilimitados con nombre, categoría, descripción, imagen, precio, duración y orden.
- Variantes excluyentes y extras acumulables, ambos con cambios de precio y duración.
- Combos formados por varios servicios, con totales automáticos o manuales.
- Asignación de uno, varios o todos los profesionales a cada servicio y combo.
- Pregunta previa opcional por servicio y respuesta guardada en la reserva.
- Reglas de cancelación y recomendación de próxima visita por servicio.
- Asignación automática cuando el cliente no elige profesional: equilibrada, rotatoria,
  por menor carga o manual.
- Creación manual de citas y clientes sin cuenta, incluidas entradas sin cita (`walk-in`).
- Bloqueos de agenda por profesional desde la rejilla.
- Reprogramación segura y exclusión de solapes en PostgreSQL, también frente a peticiones
  simultáneas.
- Lista de espera por rango de fechas y horas. Al liberarse un hueco compatible se reserva
  temporalmente durante 10 minutos y se avisa por Web Push.

## Protección frente a ausencias

- Confirmación previa configurable por nivel de riesgo del cliente.
- Liberación automática de citas no confirmadas al vencer el plazo.
- Clasificación explicable: nuevo, habitual o con riesgo.
- Límite de ausencias, límite de citas activas, restricción para el mismo día y límites por
  profesional.
- Historial de avisos, bloqueos y desbloqueos en la ficha del cliente.
- Cancelación con motivo, ausencia y asistencia/completado como estados independientes.
- No se cobran señales ni se procesa dinero entre clientes y establecimientos.

## CRM y fidelización

- Ficha propia por establecimiento; el mismo usuario puede tener una relación distinta con
  cada negocio.
- Alta automática al reservar y alta manual desde el panel.
- Buscador, preferencias, alergias, notas de estilo, notas internas, cumpleaños y consentimiento
  de marketing.
- Segmentos automáticos: nuevos, habituales, VIP, inactivos, riesgo, cumpleaños próximo y
  bloqueados.
- Programas de fidelidad por visitas, gasto o visitas a un servicio concreto.
- Packs, membresías y tarjetas regalo como saldos o unidades administrados por el negocio.
- Promociones manuales, de baja demanda y de última hora con fechas, horas, días y servicios.
- Código de recomendación por cliente y registro idempotente de recompensas.
- Campañas Web Push de cumpleaños y recuperación, solo con consentimiento y sin duplicados.

## Estadísticas avanzadas

- Facturación registrada, cobrado, propinas, ticket medio y ocupación.
- Citas, realizadas, cancelaciones, ausencias y ratios correspondientes.
- Antelación media, clientes nuevos/recurrentes y repetición.
- Evolución diaria, origen de reservas y método de cobro registrado.
- Rendimiento por servicio y profesional, incluidas comisiones estimadas y objetivos.
- Recuperación de lista de espera, uso de promociones y retención por cohorte.
- Filtro de hasta 366 días respetando la zona horaria del establecimiento.

## Equipo

- Trabajador como tercer perfil independiente, con UID permanente.
- Alta autónoma, unión mediante invitación y vinculación por UID.
- Un trabajador puede pertenecer a varios establecimientos y conservar la cuenta al cambiar
  de trabajo.
- Roles trabajador, recepción y responsable, con permisos explícitos para agenda, clientes,
  estadísticas y operaciones.
- Un trabajador normal solo ve su perfil, sus citas, rendimiento, ausencias y fichajes; nunca
  ajustes, suscripción ni permisos del establecimiento.
- Horarios individuales, vacaciones/ausencias, fichaje, comisiones, objetivos y preferencias
  de notificación.

## Productos y operaciones

- Catálogo de productos, coste, PVP, SKU, umbral de stock y movimientos de inventario.
- Consumo de productos asociado a servicios y descuento automático al completar una cita.
- Registro de ventas, líneas de servicio/producto/libres, descuentos, impuestos, propina,
  devoluciones y referencias de factura.
- Sesiones de caja con saldo inicial, entradas/salidas, efectivo esperado y descuadre.
- Protección transaccional contra stock negativo, doble devolución, doble cierre de caja y
  finalizaciones simultáneas.

> korttes **no es un TPV ni mueve dinero entre usuarios**. Caja, ventas, Bizum, tarjeta,
> transferencia, packs y tarjetas regalo son registros operativos introducidos por el negocio.
> Stripe solo procesa la suscripción mensual del establecimiento a korttes.

## Integraciones

- Enlace público, QR y guía para añadir la URL de reservas al Perfil de Empresa de Google.
- PWA instalable y Web Push con VAPID; no requiere Firebase/FCM.
- La integración pública para terceros y Reserve with Google quedan aplazados hasta que exista
  demanda y acceso al programa correspondiente.

## Pendiente deliberadamente

- Cobros, depósitos o pagos internos entre cliente y establecimiento.
- Integración pública de terceros y marketplaces.
- Automatización por correo electrónico; las comunicaciones actuales son Web Push.
- Publicación nativa en App Store/Google Play. La PWA ya funciona sin pasar por las tiendas.
