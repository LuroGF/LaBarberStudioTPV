import { createClient } from '@supabase/supabase-js';

const USERNAME_PATTERN = /^[a-z0-9][a-z0-9._-]{2,31}$/;

export default async function handler(request, response) {
  if (request.method !== 'POST') {
    response.setHeader('Allow', 'POST');
    return response.status(405).json({ error: 'METHOD_NOT_ALLOWED' });
  }

  const body = await requestBody(request);
  const username = String(body?.username ?? '').trim().toLowerCase();
  const password = String(body?.password ?? '');
  if (!USERNAME_PATTERN.test(username) || password.length < 1 || password.length > 200) {
    return invalidCredentials(response);
  }

  const supabaseUrl = process.env.SUPABASE_URL;
  const anonKey = process.env.SUPABASE_ANON_KEY;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return response.status(503).json({ error: 'LOGIN_NOT_CONFIGURED' });
  }

  try {
    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data: profile, error: profileError } = await admin
      .from('profiles')
      .select('id')
      .eq('login_username', username)
      .eq('role', 'admin')
      .maybeSingle();
    if (profileError || !profile) return invalidCredentials(response);

    const { data: userResult, error: userError } = await admin.auth.admin.getUserById(profile.id);
    const email = userResult.user?.email;
    if (userError || !email) return invalidCredentials(response);

    const auth = createClient(supabaseUrl, anonKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data: sessionResult, error: sessionError } = await auth.auth.signInWithPassword({
      email,
      password,
    });
    const session = sessionResult.session;
    if (sessionError || !session) return invalidCredentials(response);

    response.setHeader('Cache-Control', 'no-store');
    return response.status(200).json({
      accessToken: session.access_token,
      refreshToken: session.refresh_token,
    });
  } catch {
    return response.status(503).json({ error: 'LOGIN_UNAVAILABLE' });
  }
}

async function requestBody(request) {
  if (request.body && typeof request.body === 'object') return request.body;
  if (typeof request.body === 'string') {
    try {
      return JSON.parse(request.body);
    } catch {
      return null;
    }
  }

  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  if (chunks.length === 0) return null;
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    return null;
  }
}

function invalidCredentials(response) {
  return response.status(401).json({ error: 'INVALID_CREDENTIALS' });
}
