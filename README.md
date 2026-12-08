# La Barber Studio TPV

TPV web en Angular para cobrar citas y ventas sin cita, conectado al mismo proyecto Supabase que la web de La Barber Studio.

## Desarrollo

```bash
npm install
npm start
```

La aplicación se abre en `http://localhost:4200`. El acceso por nombre de usuario usa la función segura `/api/login`; para probar ese acceso localmente hay que ejecutar el proyecto mediante Vercel CLI o desplegar una vista previa. El correo real de Supabase nunca se expone en el formulario.

## Comprobaciones

```bash
npm run build
npm test
npm run verify:supabase
```

## Configuración de Vercel

La función `/api/login` necesita estas variables, configuradas para cada entorno de Vercel:

- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`

La clave `service_role` solo puede existir como secreto del servidor de Vercel. No debe guardarse en Angular, Git ni variables expuestas al navegador.

## Base de datos

Las migraciones están en `supabase/migrations`. La `0014_pos_customer_adjustments.sql` incorpora al cobro real:

- cliente y teléfono opcionales para ventas sin cita;
- cantidades repetidas de un mismo servicio;
- importes libres y un descuento por venta;
- recálculo y validación de todos los importes dentro de PostgreSQL.

La migración debe aplicarse antes de publicar esta versión.

## Documentación

- [Arquitectura](docs/ARCHITECTURE.md)
- [Cajón portamonedas](docs/CASH_DRAWER.md)
- [Preparación para VERI*FACTU](docs/VERIFACTU_READINESS.md)
- [Borrador de declaración responsable](docs/DECLARACION_RESPONSABLE_BORRADOR.md)
