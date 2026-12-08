# Preparación para VERI*FACTU

## Estado actual

El TPV **todavía no debe anunciarse como software conforme ni emitir un QR tributario**. Los justificantes actuales muestran de forma deliberada `Documento no fiscal` hasta disponer de los datos del titular, elegir la modalidad de cumplimiento y completar la implementación fiscal.

La interfaz de caja y el registro de cobros no sustituyen al sistema de facturación exigido por el Real Decreto 1007/2023 y su normativa de desarrollo.

## Lo que exige la AEAT

El sistema debe preservar integridad, conservación, accesibilidad, legibilidad, trazabilidad e inalterabilidad. Debe generar un registro por cada factura y enlazar los registros mediante la huella del registro anterior. Las facturas deben incorporar el QR con el contenido y formato oficiales.

Una factura emitida por error no se borra: se conserva y se genera el registro de anulación o la factura rectificativa que corresponda. El QR no contiene por sí mismo la huella del registro.

El productor del sistema debe mantener una declaración responsable por cada versión, visible dentro del propio sistema, y conservar las declaraciones de las versiones anteriores.

## Trabajo pendiente antes de uso fiscal

1. Confirmar titular, NIF, domicilio fiscal, régimen, series y tipos impositivos con la asesoría.
2. Elegir modalidad VERI*FACTU o no VERI*FACTU. La segunda añade requisitos de firma, registro de eventos y verificación que no conviene asumir sin diseñarla expresamente.
3. Crear el servicio fiscal del lado servidor. Angular no puede numerar facturas, calcular la huella definitiva ni custodiar secretos.
4. Generar los registros de alta y anulación con el formato, fecha, huella y encadenamiento oficiales.
5. Implementar facturas rectificativas y anulaciones sin editar ni borrar la factura original.
6. Generar el QR tributario exacto y, si se elige VERI*FACTU, el envío y tratamiento de respuestas de la AEAT.
7. Bloquear modificaciones y borrados directos sobre ventas cobradas, documentos y registros fiscales, dejando auditoría de eventos.
8. Completar pruebas de concurrencia, recuperación, duplicados, orden de numeración, exportación y conservación.
9. Completar, firmar y publicar en la aplicación la declaración responsable de la versión puesta en servicio.
10. Someter la versión final a revisión de la asesoría antes de emitir la primera factura real.

## Fechas a vigilar

Según la información publicada actualmente por la AEAT, el plazo es el **1 de enero de 2027** para contribuyentes del Impuesto sobre Sociedades y el **1 de julio de 2027** para el resto de obligados incluidos, entre ellos quienes desarrollan actividades económicas en IRPF. Debe comprobarse de nuevo antes de la puesta en producción porque la normativa y el caso concreto pueden cambiar.

## Fuentes oficiales

- [AEAT: características y requisitos de los sistemas de facturación](https://sede.agenciatributaria.gob.es/Sede/iva/sistemas-informaticos-facturacion-verifactu/preguntas-frecuentes/caracteristicas-requisitos-sistemas-informaticos-facturacion-multiple.html)
- [AEAT: registros de facturación y anulación](https://sede.agenciatributaria.gob.es/Sede/iva/sistemas-informaticos-facturacion-verifactu/preguntas-frecuentes/registros-facturacion-anulacion.html)
- [AEAT: huella o hash](https://sede.agenciatributaria.gob.es/Sede/iva/sistemas-informaticos-facturacion-verifactu/preguntas-frecuentes/huella-hash.html?faqId=4090024ac9572910VgnVCM100000dc381e0aRCRD)
- [AEAT: declaración responsable](https://sede.agenciatributaria.gob.es/Sede/iva/sistemas-informaticos-facturacion-verifactu/preguntas-frecuentes/certificacion-sistemas-informaticos-declaracion-responsable.html?faqId=622a77fe52572910VgnVCM100000dc381e0aRCRD)
- [AEAT: modalidades de cumplimiento](https://sede.agenciatributaria.gob.es/Sede/iva/sistemas-informaticos-facturacion-verifactu/cuestiones-generales/modalidades-cumplimiento-obligaciones.html)
- [AEAT: plazos de aplicación](https://sede.agenciatributaria.gob.es/Sede/iva/sistemas-informaticos-facturacion-verifactu/preguntas-frecuentes/cuestiones-generales-objeto.html)
