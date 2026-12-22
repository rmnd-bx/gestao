/*
 * REMIND Gestão · ponte com a API do LinkedIn (Cloudflare Worker)
 *
 * Por que existe: o LinkedIn exige a chave secreta do app para trocar o código de login
 * por um token, e a API não aceita chamadas diretas do navegador (sem CORS).
 *
 * Variáveis do Worker (Settings → Variables and Secrets):
 *   LI_CLIENT_ID      texto   Client ID do app no LinkedIn
 *   LI_CLIENT_SECRET  secreto Primary Client Secret do app no LinkedIn
 *
 * Também guarda o acesso de Meta e Google (os logins feitos no navegador duram só 1–2 horas):
 *   META_APP_ID / META_APP_SECRET           app "REMIND Gestão" da Meta (o segredo como Secret)
 *   GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET cliente OAuth do projeto remind-gestao (o segredo como Secret)
 *
 * Rotas:
 *   GET /login?return=<url>   → manda para a tela de autorização do LinkedIn
 *   GET /callback             → troca o código pelo token e volta ao sistema com #metricas/li=<token>&exp=<segundos>
 *   POST /meta/exchange {token} → troca o token curto da Meta por um de 60 dias
 *   GET /google/login?return=<url> → login do Google com acesso offline
 *   GET /google/callback         → volta ao sistema com #metricas/ga=<token>&gexp=<s>&grt=<renovação cifrada>
 *   GET /google/login?kind=yt&return=<url> → login do YouTube; volta com #metricas/yt=<token>&yexp=<s>&yrt=<renovação cifrada>
 *   POST /google/refresh {rt}    → novo token do Google a partir da renovação cifrada (vale para GA e YouTube)
 *   GET /tiktok/login?return=<url> → login do TikTok (Login Kit); volta com #metricas/tt=<token>&texp=<s>&trt=<renovação cifrada>
 *   POST /tiktok/refresh {rt}    → novo token do TikTok
 *   GET|POST /tiktok/api/<caminho> → repassa para https://open.tiktokapis.com/v2/<caminho> (o TikTok não aceita chamadas do navegador)
 *   (TT_CLIENT_KEY em [vars]; TT_CLIENT_SECRET como Secret)
 *   GET /api/<caminho>?<query> → repassa para https://api.linkedin.com/rest/<caminho> com o token do cabeçalho Authorization
 */
const APP_ORIGIN = 'https://gestao.rmnd.com.br';
const SCOPES = 'r_organization_social rw_organization_admin r_organization_followers';
// Versão da API do LinkedIn: cada uma vale ~1 ano. Começa no mês atual e volta mês a mês até achar uma ativa.
let liVersion = null;
const ym = (d) => d.getUTCFullYear() + String(d.getUTCMonth() + 1).padStart(2, '0');
const badVersion = async (r) => (r.status === 426 || r.status === 400) && /version/i.test(await r.clone().text().catch(() => ''));

const cors = origin => ({
  'Access-Control-Allow-Origin': origin === APP_ORIGIN ? APP_ORIGIN : 'null',
  'Access-Control-Allow-Headers': 'Authorization, X-RestLi-Method, Content-Type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Max-Age': '86400',
  'Vary': 'Origin'
});

const GA_SCOPE = 'https://www.googleapis.com/auth/analytics.readonly';
// YouTube (projeto 1banda): mesmo cliente OAuth do Google, login separado com a conta dona do canal.
const YT_SCOPE = 'https://www.googleapis.com/auth/youtube.readonly https://www.googleapis.com/auth/yt-analytics.readonly';
const json = (o, origin, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...cors(origin), 'Content-Type': 'application/json' } });
const b64u = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
// A renovação do Google vai cifrada para o navegador: só este Worker consegue usá-la.
async function rtKey(env) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(env.GOOGLE_CLIENT_SECRET), 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new TextEncoder().encode('remind-rt'), info: new Uint8Array() }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function seal(env, text) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await rtKey(env), new TextEncoder().encode(text));
  return b64u(iv) + '.' + b64u(ct);
}
async function unseal(env, blob) {
  const [iv, ct] = String(blob || '').split('.');
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64u(iv) }, await rtKey(env), unb64u(ct));
  return new TextDecoder().decode(pt);
}
function startLogin(url, ret, cookie, authUrl) {
  if (!ret.startsWith(APP_ORIGIN + '/')) return new Response('return inválido', { status: 400 });
  const nonce = crypto.randomUUID();
  authUrl.searchParams.set('state', nonce);
  return new Response(null, { status: 302, headers: {
    Location: authUrl.toString(),
    'Set-Cookie': `${cookie}=${nonce}|${encodeURIComponent(ret)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=600`
  }});
}
function readState(req, cookie) {
  const ck = (req.headers.get('Cookie') || '').match(new RegExp(cookie + '=([^;]+)'));
  const [nonce, retEnc] = ck ? ck[1].split('|') : [];
  return { nonce, ret: retEnc ? decodeURIComponent(retEnc) : APP_ORIGIN + '/#metricas' };
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const origin = req.headers.get('Origin') || '';
    const self = url.origin;

    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(origin) });

    if (url.pathname === '/login') {
      const ret = url.searchParams.get('return') || APP_ORIGIN + '/#metricas';
      if (!ret.startsWith(APP_ORIGIN + '/')) return new Response('return inválido', { status: 400 });
      const nonce = crypto.randomUUID();
      const auth = new URL('https://www.linkedin.com/oauth/v2/authorization');
      auth.search = new URLSearchParams({
        response_type: 'code', client_id: env.LI_CLIENT_ID, redirect_uri: self + '/callback',
        scope: SCOPES, state: nonce
      });
      return new Response(null, { status: 302, headers: {
        Location: auth.toString(),
        'Set-Cookie': `li_state=${nonce}|${encodeURIComponent(ret)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=600`
      }});
    }

    if (url.pathname === '/callback') {
      const ck = (req.headers.get('Cookie') || '').match(/li_state=([^;]+)/);
      const [nonce, retEnc] = ck ? ck[1].split('|') : [];
      const ret = retEnc ? decodeURIComponent(retEnc) : APP_ORIGIN + '/#metricas';
      const back = frag => new Response(null, { status: 302, headers: {
        Location: ret.split('#')[0] + '#metricas/' + frag,
        'Set-Cookie': 'li_state=; Path=/; Max-Age=0'
      }});
      if (url.searchParams.get('error')) return back('li_err=' + encodeURIComponent(url.searchParams.get('error_description') || url.searchParams.get('error')));
      if (!nonce || url.searchParams.get('state') !== nonce) return back('li_err=' + encodeURIComponent('Sessão de login expirada. Tente de novo.'));
      const r = await fetch('https://www.linkedin.com/oauth/v2/accessToken', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'authorization_code', code: url.searchParams.get('code'),
          redirect_uri: self + '/callback', client_id: env.LI_CLIENT_ID, client_secret: (env.LI_CLIENT_SECRET || '').trim()
        })
      });
      const j = await r.json().catch(() => ({}));
      if (!j.access_token) return back('li_err=' + encodeURIComponent(j.error_description || 'Falha ao obter o token'));
      return back('li=' + encodeURIComponent(j.access_token) + '&exp=' + (j.expires_in || 0));
    }

    if (url.pathname === '/meta/exchange' && req.method === 'POST') {
      if (origin !== APP_ORIGIN) return new Response('origem não permitida', { status: 403 });
      const { token } = await req.json().catch(() => ({}));
      if (!token) return json({ error: 'sem token' }, origin, 400);
      const q = new URLSearchParams({ grant_type: 'fb_exchange_token', client_id: env.META_APP_ID, client_secret: env.META_APP_SECRET, fb_exchange_token: token });
      const r = await fetch('https://graph.facebook.com/v22.0/oauth/access_token?' + q);
      const j = await r.json().catch(() => ({}));
      if (!j.access_token) return json({ error: (j.error && j.error.message) || 'falha na troca' }, origin, 400);
      return json({ access_token: j.access_token, expires_in: j.expires_in || 5184000 }, origin);
    }

    if (url.pathname === '/google/login') {
      const yt = url.searchParams.get('kind') === 'yt';
      const auth = new URL('https://accounts.google.com/o/oauth2/v2/auth');
      auth.search = new URLSearchParams({
        response_type: 'code', client_id: env.GOOGLE_CLIENT_ID, redirect_uri: self + '/google/callback',
        scope: yt ? YT_SCOPE : GA_SCOPE, access_type: 'offline', prompt: 'consent', include_granted_scopes: yt ? 'false' : 'true'
      });
      // O tipo de login vai marcado no endereço de volta (#yt), que fica guardado no cookie de estado.
      const ret = (url.searchParams.get('return') || APP_ORIGIN + '/#metricas').split('#')[0] + (yt ? '#yt' : '#metricas');
      return startLogin(url, ret, 'g_state', auth);
    }

    if (url.pathname === '/google/callback') {
      const { nonce, ret } = readState(req, 'g_state');
      const back = frag => new Response(null, { status: 302, headers: { Location: ret.split('#')[0] + '#metricas/' + frag, 'Set-Cookie': 'g_state=; Path=/; Max-Age=0' } });
      const ek = ret.endsWith('#yt') ? 'yt_err=' : 'ga_err=';
      if (url.searchParams.get('error')) return back(ek + encodeURIComponent(url.searchParams.get('error') === 'access_denied' ? 'Permissão não concedida.' : url.searchParams.get('error')));
      if (!nonce || url.searchParams.get('state') !== nonce) return back(ek + encodeURIComponent('Sessão de login expirada. Tente de novo.'));
      const r = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ grant_type: 'authorization_code', code: url.searchParams.get('code'), redirect_uri: self + '/google/callback', client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET })
      });
      const j = await r.json().catch(() => ({}));
      if (!j.access_token) return back(ek + encodeURIComponent(j.error_description || 'Falha ao obter o token'));
      if (ret.endsWith('#yt')) {
        if (!(j.scope || '').includes('yt-analytics.readonly')) return back('yt_err=' + encodeURIComponent('Marque as permissões do YouTube para continuar.'));
        const yrt = j.refresh_token ? await seal(env, j.refresh_token) : '';
        return back('yt=' + encodeURIComponent(j.access_token) + '&yexp=' + (j.expires_in || 3600) + '&yrt=' + encodeURIComponent(yrt));
      }
      if (!(j.scope || '').includes(GA_SCOPE)) return back('ga_err=' + encodeURIComponent('Marque a permissão de leitura do Google Analytics para continuar.'));
      const rt = j.refresh_token ? await seal(env, j.refresh_token) : '';
      return back('ga=' + encodeURIComponent(j.access_token) + '&gexp=' + (j.expires_in || 3600) + '&grt=' + encodeURIComponent(rt));
    }

    if (url.pathname === '/google/refresh' && req.method === 'POST') {
      if (origin !== APP_ORIGIN) return new Response('origem não permitida', { status: 403 });
      const { rt } = await req.json().catch(() => ({}));
      let refresh;
      try { refresh = await unseal(env, rt); } catch (e) { return json({ error: 'renovação inválida' }, origin, 401); }
      const r = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: refresh, client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET })
      });
      const j = await r.json().catch(() => ({}));
      if (!j.access_token) return json({ error: j.error || 'falha' }, origin, 401);
      return json({ access_token: j.access_token, expires_in: j.expires_in || 3600 }, origin);
    }

    if (url.pathname === '/tiktok/login') {
      const auth = new URL('https://www.tiktok.com/v2/auth/authorize/');
      auth.search = new URLSearchParams({ client_key: env.TT_CLIENT_KEY, response_type: 'code', redirect_uri: self + '/tiktok/callback',
        scope: 'user.info.basic,user.info.profile,user.info.stats,video.list' });
      return startLogin(url, url.searchParams.get('return') || APP_ORIGIN + '/#metricas', 't_state', auth);
    }
    if (url.pathname === '/tiktok/callback') {
      const { nonce, ret } = readState(req, 't_state');
      const back = frag => new Response(null, { status: 302, headers: { Location: ret.split('#')[0] + '#metricas/' + frag, 'Set-Cookie': 't_state=; Path=/; Max-Age=0' } });
      if (url.searchParams.get('error')) return back('tt_err=' + encodeURIComponent(url.searchParams.get('error_description') || 'Permissão não concedida.'));
      if (!nonce || url.searchParams.get('state') !== nonce) return back('tt_err=' + encodeURIComponent('Sessão de login expirada. Tente de novo.'));
      const r = await fetch('https://open.tiktokapis.com/v2/oauth/token/', {
        method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ client_key: env.TT_CLIENT_KEY, client_secret: (env.TT_CLIENT_SECRET || '').trim(), code: url.searchParams.get('code'), grant_type: 'authorization_code', redirect_uri: self + '/tiktok/callback' })
      });
      const j = await r.json().catch(() => ({}));
      if (!j.access_token) return back('tt_err=' + encodeURIComponent(j.error_description || j.error || 'Falha ao obter o token'));
      const trt = j.refresh_token ? await seal(env, j.refresh_token) : '';
      return back('tt=' + encodeURIComponent(j.access_token) + '&texp=' + (j.expires_in || 86400) + '&trt=' + encodeURIComponent(trt));
    }
    if (url.pathname === '/tiktok/refresh' && req.method === 'POST') {
      if (origin !== APP_ORIGIN) return new Response('origem não permitida', { status: 403 });
      const { rt } = await req.json().catch(() => ({}));
      let refresh;
      try { refresh = await unseal(env, rt); } catch (e) { return json({ error: 'renovação inválida' }, origin, 401); }
      const r = await fetch('https://open.tiktokapis.com/v2/oauth/token/', {
        method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ client_key: env.TT_CLIENT_KEY, client_secret: (env.TT_CLIENT_SECRET || '').trim(), grant_type: 'refresh_token', refresh_token: refresh })
      });
      const j = await r.json().catch(() => ({}));
      if (!j.access_token) return json({ error: j.error || 'falha' }, origin, 401);
      // O TikTok pode trocar a renovação a cada uso: devolve a nova, cifrada.
      return json({ access_token: j.access_token, expires_in: j.expires_in || 86400, rt: j.refresh_token ? await seal(env, j.refresh_token) : '' }, origin);
    }
    if (url.pathname.startsWith('/tiktok/api/')) {
      if (origin !== APP_ORIGIN) return new Response('origem não permitida', { status: 403 });
      const authz = req.headers.get('Authorization') || '';
      if (!authz.startsWith('Bearer ')) return new Response('sem token', { status: 401, headers: cors(origin) });
      const path = url.pathname.slice(12);
      if (!/^[A-Za-z0-9/_.\-]+$/.test(path)) return new Response('caminho inválido', { status: 400, headers: cors(origin) });
      const init = { method: req.method === 'POST' ? 'POST' : 'GET', headers: { Authorization: authz } };
      if (init.method === 'POST') { init.headers['Content-Type'] = 'application/json'; init.body = await req.text(); }
      const r = await fetch('https://open.tiktokapis.com/v2/' + path + url.search, init);
      return new Response(r.body, { status: r.status, headers: { ...cors(origin), 'Content-Type': r.headers.get('Content-Type') || 'application/json' } });
    }

    if (url.pathname.startsWith('/api/')) {
      if (origin !== APP_ORIGIN) return new Response('origem não permitida', { status: 403 });
      const authz = req.headers.get('Authorization') || '';
      if (!authz.startsWith('Bearer ')) return new Response('sem token', { status: 401, headers: cors(origin) });
      const path = url.pathname.slice(5);
      if (!/^[A-Za-z0-9/_:%.\-]+$/.test(path)) return new Response('caminho inválido', { status: 400, headers: cors(origin) });
      const headers = { Authorization: authz, 'X-Restli-Protocol-Version': '2.0.0' };
      const m = req.headers.get('X-RestLi-Method'); if (m) headers['X-RestLi-Method'] = m;
      const call = (v) => fetch('https://api.linkedin.com/rest/' + path + url.search, { headers: { ...headers, 'LinkedIn-Version': v } });
      let r = liVersion ? await call(liVersion) : null;
      if (!r || await badVersion(r)) {
        const d = new Date();
        for (let i = 0; i < 14; i++) {
          const v = ym(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - i, 1)));
          r = await call(v);
          if (!(await badVersion(r))) { liVersion = v; break; }
        }
      }
      return new Response(r.body, { status: r.status, headers: { ...cors(origin), 'Content-Type': r.headers.get('Content-Type') || 'application/json' } });
    }

    return new Response('REMIND Gestão · LinkedIn', { status: 200 });
  }
};
