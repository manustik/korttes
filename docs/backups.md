# Copias externas de Supabase

korttes usa Supabase Free para base de datos, Auth y Storage. La aplicación se
ejecuta en un servidor propio de Hetzner. Como el plan Free puede pausarse y no
ofrece las mismas copias restaurables que Pro, el servidor conserva una copia
externa diaria de:

- PostgreSQL en formato custom de `pg_dump`.
- Todos los buckets y objetos de Supabase Storage.

## Configuración del servidor

El archivo `/etc/korttes/backup.env` debe pertenecer a `root:root`, tener modo
`600` y contener únicamente:

```dotenv
DIRECT_DATABASE_URL="postgresql://..."
VITE_SUPABASE_URL="https://project-ref.supabase.co"
SUPABASE_SECRET_KEY="sb_secret_..."
```

La tarea diaria se ejecuta con `flock` para impedir solapamientos:

```cron
17 3 * * * root flock -n /run/korttes-backup.lock /opt/korttes-backup/backup-supabase.sh >>/var/log/korttes-backup.log 2>&1
```

Las copias se guardan en `/var/backups/korttes` con permisos privados y se
conservan 14 días. Este directorio debe copiarse además a una ubicación externa
al servidor para cubrir una avería completa de Hetzner.

## Restauración

La restricción que impide solapar citas usa la extensión `btree_gist`. El
proyecto de destino debe tenerla disponible antes de restaurar el esquema de
la aplicación:

```sql
CREATE EXTENSION IF NOT EXISTS btree_gist;
```

La base de datos se restaura en un proyecto nuevo con:

```bash
pg_restore --clean --if-exists --no-owner --no-privileges \
  --dbname="postgresql://..." database.dump
```

Los objetos de `storage/` deben subirse a buckets con los mismos nombres. El
archivo `storage/manifest.json` conserva el listado de buckets y su visibilidad.

## Verificación automatizada

`scripts/verify-supabase-backup.sh` comprueba los hashes, valida el archivo de
`pg_dump` y restaura el esquema `public` en un PostgreSQL 17 desechable. El
contenedor temporal siempre se elimina al terminar:

```bash
/opt/korttes-backup/verify-supabase-backup.sh
```

La verificación del esquema `public` no sustituye el simulacro completo de
recuperación de Auth y Storage en un proyecto Supabase desechable, que debe
realizarse antes del lanzamiento. Una copia que nunca se ha restaurado no se
considera verificada.
