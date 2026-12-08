import { readFile } from 'node:fs/promises';
import { createClient } from '@supabase/supabase-js';

const configPath = new URL('../src/app/core/supabase/supabase.config.ts', import.meta.url);
const configText = await readFile(configPath, 'utf8');
const url = configText.match(/url:\s*['"]([^'"]+)['"]/)?.[1] ?? '';
const anonKey = configText.match(/anonKey:\s*['"]([^'"]+)['"]/)?.[1] ?? '';

if (!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(url) || anonKey.length < 20) {
  console.error('Supabase no está configurado correctamente.');
  process.exitCode = 1;
} else {
  const supabase = createClient(url, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data, error, count } = await supabase
    .from('services')
    .select('id', { count: 'exact' })
    .eq('is_active', true)
    .is('deleted_at', null);

  if (error) {
    console.error(`Conexión fallida: ${error.message}`);
    process.exitCode = 1;
  } else {
    console.log(
      JSON.stringify({
        connected: true,
        host: new URL(url).host,
        activeServices: count ?? data.length,
      }),
    );
  }
}
