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
 * Rotas:
 *   GET /login?return=<url>   → manda para a tela de autorização do LinkedIn
 *   GET /callback             → troca o código pelo token e volta ao sistema com #metricas/li=<token>&exp=<segundos>
 *   GET /api/<caminho>?<query> → repassa para https://api.linkedin.com/rest/<caminho> com o token do cabeçalho Authorization
 */
const APP_ORIGIN = 'https://gestao.rmnd.com.br';
const SCOPES = 'r_organization_social rw_organization_admin r_organization_followers';
const LI_VERSION = '202511';

const cors = origin => ({
  'Access-Control-Allow-Origin': origin === APP_ORIGIN ? APP_ORIGIN : 'null',
  'Access-Control-Allow-Headers': 'Authorization, X-RestLi-Method',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Max-Age': '86400',
  'Vary': 'Origin'
});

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
          redirect_uri: self + '/callback', client_id: env.LI_CLIENT_ID, client_secret: env.LI_CLIENT_SECRET
        })
      });
      const j = await r.json().catch(() => ({}));
      if (!j.access_token) return back('li_err=' + encodeURIComponent(j.error_description || 'Falha ao obter o token'));
      return back('li=' + encodeURIComponent(j.access_token) + '&exp=' + (j.expires_in || 0));
    }

    if (url.pathname.startsWith('/api/')) {
      if (origin !== APP_ORIGIN) return new Response('origem não permitida', { status: 403 });
      const authz = req.headers.get('Authorization') || '';
      if (!authz.startsWith('Bearer ')) return new Response('sem token', { status: 401, headers: cors(origin) });
      const path = url.pathname.slice(5);
      if (!/^[A-Za-z0-9/_:%.\-]+$/.test(path)) return new Response('caminho inválido', { status: 400, headers: cors(origin) });
      const headers = { Authorization: authz, 'LinkedIn-Version': LI_VERSION, 'X-Restli-Protocol-Version': '2.0.0' };
      const m = req.headers.get('X-RestLi-Method'); if (m) headers['X-RestLi-Method'] = m;
      const r = await fetch('https://api.linkedin.com/rest/' + path + url.search, { headers });
      return new Response(r.body, { status: r.status, headers: { ...cors(origin), 'Content-Type': r.headers.get('Content-Type') || 'application/json' } });
    }

    return new Response('REMIND Gestão · LinkedIn', { status: 200 });
  }
};
