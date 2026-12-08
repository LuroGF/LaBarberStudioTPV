# Integración del cajón VEVOR EK330

La VEVOR EK330 utiliza un conector RJ11/RJ12 de 6 pines y 12 V. Debe conectarse al puerto `DK` o
`Cash Drawer` de una impresora térmica compatible con el estándar Epson. La impresora envía el
pulso eléctrico que libera el cajón; el cajón no se conecta directamente al navegador ni a Vercel.

El TPV ya incluye un adaptador que llama a un pequeño servicio instalado en el ordenador de caja.
Ese servicio será el responsable de enviar a la impresora el comando ESC/POS de apertura y, en una
fase posterior, de imprimir el ticket sin depender del diálogo del navegador.

## Contrato esperado

- Dirección por defecto: `http://127.0.0.1:17809/open-drawer`
- Método: `POST`
- Cuerpo: `{ "source": "la-barber-tpv" }`
- Respuesta correcta: HTTP `200` o `204`
- CORS permitido para la dirección desde la que se ejecute el TPV.

La configuración está en `src/app/core/hardware/pos-hardware.config.ts`. La integración permanece
desactivada hasta conocer la marca, el modelo y la conexión de la impresora de tickets.

Cuando esté disponible el puente local, cambia `enabled` a `true`. Si el puente no responde, el TPV
avisa y permite continuar con apertura manual; nunca registra el cobro silenciosamente como si el
cajón se hubiera abierto.

## Datos necesarios para terminarla

1. Marca y modelo de la impresora de tickets.
2. Conexión de la impresora al PC: USB, serie, Ethernet o Bluetooth.
3. Confirmar que la impresora dispone de puerto RJ11/RJ12 para cajón.
4. Sistema operativo del equipo donde se usará la caja.
