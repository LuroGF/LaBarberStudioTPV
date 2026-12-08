const USERNAME_PATTERN = /^[a-z0-9][a-z0-9._-]{2,31}$/;

export default async function handler(request, response) {
  if (request.method !== 'POST') {
    response.setHeader('Allow', 'POST');
    return response.status(405).json({ error: 'METHOD_NOT_ALLOWED' });
  }

  const username = String(request.body?.username ?? '').trim().toLowerCase();
  const password = String(request.body?.password ?? '');
  if (!USERNAME_PATTERN.test(username) || password.length < 1 || password.length > 200) {
    return response.status(401).json({ error: 'INVALID_CREDENTIALS' });
  }

  const supabaseUrl = process.env.SUPABASE_URL;
  const anonKey = process.env.SUPABASE_ANON_KEY;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return response.status(503).json({ error: 'LOGIN_NOT_CONFIGURED' });
  }

  try {
    const profileResponse = await fetch(
      `${supabaseUrl}/rest/v1/profiles?select=id&login_username=eq.${encodeURIComponent(username)}&role=eq.admin`,
      {
        headers: {
          apikey: serviceRoleKey,
          Authorization: `Bearer ${serviceRoleKey}`,
          Accept: 'application/vnd.pgrst.object+json',
        },
      },
    );
    if (!profileResponse.ok) return invalidCredentials(response);
    const profile = await profileResponse.json();
    if (typeof profile?.id !== 'string') return invalidCredentials(response);

    const userResponse = await fetch(`${supabaseUrl}/auth/v1/admin/users/${profile.id}`, {
      headers: {
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
      },
    });
    if (!userResponse.ok) return invalidCredentials(response);
    const user = await userResponse.json();
    if (typeof user?.email !== 'string') return invalidCredentials(response);

    const tokenResponse = await fetch(`${supabaseUrl}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: { apikey: anonKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: user.email, password }),
    });
    if (!tokenResponse.ok) return invalidCredentials(response);
    const session = await tokenResponse.json();
    if (typeof session?.access_token !== 'string' || typeof session?.refresh_token !== 'string') {
      return invalidCredentials(response);
    }

    response.setHeader('Cache-Control', 'no-store');
    return response.status(200).json({
      accessToken: session.access_token,
      refreshToken: session.refresh_token,
    });
  } catch {
    return response.status(503).json({ error: 'LOGIN_UNAVAILABLE' });
  }
}

function invalidCredentials(response) {
  return response.status(401).json({ error: 'INVALID_CREDENTIALS' });
}
