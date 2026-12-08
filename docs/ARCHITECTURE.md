# Arquitectura del TPV

## Alcance inicial

El TPV Angular comparte negocio y autenticación con la web de reservas, pero se despliega como una aplicación independiente. La fuente de datos seguirá siendo el mismo proyecto Supabase/PostgreSQL.

Sin configuración existe un modo de demostración. Con Supabase configurado, la caja registra ventas reales con o sin cita, admite varios servicios, genera justificantes imprimibles y permite emitir documentos fiscales locales desde el histórico.

## Límites de responsabilidad

- Angular: interfaz de caja, selección de servicios, medios de pago y consulta de ventas.
- Supabase Auth/RLS: sesión y autorización de administradores o personal.
- PostgreSQL/RPC segura: cierre atómico de venta, numeración, impuestos, pago y actualización de la cita.
- Servicio fiscal: registro de facturación, encadenamiento de huellas, QR, anulaciones y comunicación VERI*FACTU cuando corresponda.
- Servicio de impresión local: ticket e integración futura con impresora/cajón.

El navegador nunca debe decidir el número definitivo de factura, calcular la huella fiscal ni guardar una clave `service_role`.

## Modelo implementado

- `sales`: cabecera de la operación, cliente/cita opcional, totales y estado.
- `sale_items`: instantánea inmutable del concepto, cantidad, precio, tipo y cuota de IVA.
- `payments`: uno o varios cobros por venta, medio, importe y referencia.
- `invoices`: serie, número, tipo de factura, fecha, emisor/receptor y enlace a la venta.
- `billing_records`: registro de alta/anulación, huella anterior, huella propia, XML y estado de envío.
- `fiscal_events`: eventos técnicos y auditoría.

Una venta cobrada no se editará. Las correcciones se representarán mediante anulación o factura rectificativa según el caso.

## Pendiente antes de producción fiscal

La estructura local está preparada, pero antes de emitir documentos fiscales reales hay que confirmar:

1. Titular: autónomo o sociedad.
2. NIF, nombre fiscal y domicilio.
3. Régimen y tipos de IVA aplicables a cada servicio/producto.
4. Series de factura simplificada, completa y rectificativa.
5. Modalidad fiscal elegida y fecha de puesta en producción.

## Referencias fiscales verificadas

- [AEAT: Sistemas Informáticos de Facturación y VERI*FACTU](https://sede.agenciatributaria.gob.es/Sede/iva/sistemas-informaticos-facturacion-verifactu.html)
- [BOE: Real Decreto 1007/2023, texto consolidado](https://www.boe.es/eli/es/rd/2023/12/05/1007/con)
- [BOE: Orden HAC/1177/2024, texto consolidado](https://www.boe.es/eli/es/o/2024/10/17/hac1177/con/20241028)

Según las fuentes consultadas el 21 de noviembre de 2026, los plazos publicados son el 1 de enero de 2027 para contribuyentes del Impuesto sobre Sociedades y el 1 de julio de 2027 para el resto de obligados incluidos. Antes de producción se volverán a verificar normativa, alcance y situación fiscal concreta del negocio.
