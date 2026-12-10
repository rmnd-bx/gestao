/* Módulo Métricas: dados do site (Google Analytics 4), anúncios, Instagram e LinkedIn.
   O site lê a API do GA4 direto do navegador, com um token de leitura (analytics.readonly)
   pedido pelo login do Google. Nada de chave secreta no código. */
(function(){
const A=window.APP; if(!A) return;
const {h,toast}=A;

const GA={
  clientId:'38618600134-qija4viroem4t09pta5navaea1kqc0fq.apps.googleusercontent.com',
  property:'483598869',
  scope:'https://www.googleapis.com/auth/analytics.readonly',
  since:'2026-12-10'   // dia em que a tag G-Y2YJLCSPY8 entrou no site
};
const TKEY='remind-ga-token', PKEY='remind-metricas';
const CHANNELS=[
  {id:'site',name:'Site'},
  {id:'ads',name:'Anúncios'},
  {id:'instagram',name:'Instagram'},
  {id:'linkedin',name:'LinkedIn'}
];
const PERIODS=[{id:'7',name:'7 dias'},{id:'28',name:'28 dias'},{id:'90',name:'90 dias'},{id:'mes',name:'Este mês'}];
const SERIES=[{id:'activeUsers',name:'Usuários'},{id:'sessions',name:'Sessões'},{id:'screenPageViews',name:'Visualizações'}];

let pref={ch:'site',period:'28',series:'activeUsers'};
try{ Object.assign(pref,JSON.parse(localStorage.getItem(PKEY)||'{}')); }catch(e){}
const savePref=()=>{ try{ localStorage.setItem(PKEY,JSON.stringify(pref)); }catch(e){} };

let token=null;
try{ const t=JSON.parse(localStorage.getItem(TKEY)||'null'); if(t&&t.exp>Date.now()+60000) token=t; }catch(e){}
let cache={}, loading=false, err='', tokenClient=null, gisLoad=null, active=false;

const root=()=>document.getElementById('mt-root');
const note=t=>{ const n=document.getElementById('mt-note'); if(n) n.textContent=t||''; };

/* ---------- datas ---------- */
const pad=n=>String(n).padStart(2,'0');
const ymd=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const addDays=(d,n)=>{ const x=new Date(d); x.setDate(x.getDate()+n); return x; };
function ranges(p){
  const today=new Date(); today.setHours(0,0,0,0);
  let start, days;
  if(p==='mes'){ start=new Date(today.getFullYear(),today.getMonth(),1); days=Math.round((today-start)/864e5)+1; }
  else { days=+p; start=addDays(today,-(days-1)); }
  const pEnd=addDays(start,-1), pStart=addDays(pEnd,-(days-1));
  return {cur:{startDate:ymd(start),endDate:ymd(today)},prev:{startDate:ymd(pStart),endDate:ymd(pEnd)},days};
}
const fmtDay=s=>{ const [y,m,d]=s.split('-'); return d+'/'+m; };

/* ---------- números ---------- */
const nf=new Intl.NumberFormat('pt-BR');
const num=v=>nf.format(Math.round(+v||0));
const pct=v=>(+v*100).toLocaleString('pt-BR',{maximumFractionDigits:1})+'%';
const dur=s=>{ s=Math.round(+s||0); const m=Math.floor(s/60); return m+'min '+pad(s%60)+'s'; };

/* ---------- Google: login e API ---------- */
function loadGis(){
  if(window.google&&google.accounts&&google.accounts.oauth2) return Promise.resolve();
  if(gisLoad) return gisLoad;
  gisLoad=new Promise((res,rej)=>{
    const s=document.createElement('script'); s.src='https://accounts.google.com/gsi/client'; s.async=true;
    s.onload=()=>res(); s.onerror=()=>{ gisLoad=null; rej(new Error('gis')); };
    document.head.appendChild(s);
  });
  return gisLoad;
}
async function connect(){
  try{ await loadGis(); }catch(e){ toast('Não foi possível abrir o login do Google'); return; }
  if(!tokenClient) tokenClient=google.accounts.oauth2.initTokenClient({
    client_id:GA.clientId, scope:GA.scope,
    callback:r=>{
      if(!r||r.error||!r.access_token){ err=r&&r.error==='access_denied'?'Permissão não concedida.':'Não foi possível conectar.'; render(); return; }
      if(!google.accounts.oauth2.hasGrantedAllScopes(r,GA.scope)){ err='Marque a permissão de leitura do Google Analytics para continuar.'; render(); return; }
      token={access:r.access_token,exp:Date.now()+(+r.expires_in||3600)*1000};
      try{ localStorage.setItem(TKEY,JSON.stringify(token)); }catch(e){}
      err=''; cache={}; load();
    },
    error_callback:e=>{ if(e&&e.type==='popup_closed') return; err='Não foi possível abrir o login do Google.'; render(); }
  });
  tokenClient.requestAccessToken({prompt:token?'':'select_account'});
}
function disconnect(){
  if(token&&window.google&&google.accounts) try{ google.accounts.oauth2.revoke(token.access,()=>{}); }catch(e){}
  token=null; cache={}; try{ localStorage.removeItem(TKEY); }catch(e){}
  render();
}
const tokenOk=()=>token&&token.exp>Date.now()+30000;

async function batch(requests){
  const r=await fetch('https://analyticsdata.googleapis.com/v1beta/properties/'+GA.property+':batchRunReports',{
    method:'POST',headers:{'Authorization':'Bearer '+token.access,'Content-Type':'application/json'},
    body:JSON.stringify({requests})
  });
  if(r.status===401){ token=null; try{ localStorage.removeItem(TKEY); }catch(e){} throw new Error('expirou'); }
  if(r.status===403) throw new Error('sem-acesso');
  if(!r.ok) throw new Error('api '+r.status);
  return (await r.json()).reports||[];
}
const rows=rep=>(rep&&rep.rows||[]).map(r=>({d:(r.dimensionValues||[]).map(x=>x.value),m:(r.metricValues||[]).map(x=>+x.value||0)}));
const top=(dim,metric,R,limit,extra)=>({dateRanges:[R.cur],dimensions:[{name:dim}],metrics:[{name:metric}],orderBys:[{metric:{metricName:metric},desc:true}],limit,...(extra||{})});

async function load(){
  if(!tokenOk()){ render(); return; }
  const key=pref.period;
  loading=true; err=''; render();
  const R=ranges(key);
  const TOT=['activeUsers','newUsers','sessions','screenPageViews','engagementRate','averageSessionDuration','keyEvents'];
  try{
    const [a,b]=await Promise.all([
      batch([
        {dateRanges:[{...R.cur,name:'cur'},{...R.prev,name:'prev'}],metrics:TOT.map(name=>({name}))},
        {dateRanges:[R.cur],dimensions:[{name:'date'}],metrics:SERIES.map(s=>({name:s.id})),orderBys:[{dimension:{dimensionName:'date'}}],limit:400},
        top('sessionDefaultChannelGroup','sessions',R,10),
        top('pagePath','screenPageViews',R,10),
        top('deviceCategory','sessions',R,5)
      ]),
      batch([
        top('sessionSource','sessions',R,10),
        top('city','activeUsers',R,8),
        top('eventName','keyEvents',R,10,{metricFilter:{filter:{fieldName:'keyEvents',numericFilter:{operation:'GREATER_THAN',value:{int64Value:'0'}}}}})
      ])
    ]);
    const tot={cur:{},prev:{}};
    rows(a[0]).forEach(r=>{ const k=r.d[0]==='prev'?'prev':'cur'; TOT.forEach((m,i)=>tot[k][m]=r.m[i]); });
    const byDay={}; rows(a[1]).forEach(r=>{ byDay[r.d[0]]=r.m; });
    const daily=[]; for(let d=new Date(R.cur.startDate+'T00:00');ymd(d)<=R.cur.endDate;d=addDays(d,1)){ const k=ymd(d); const v=byDay[k.replace(/-/g,'')]||[0,0,0]; daily.push({date:k,v}); }
    const list=rep=>rows(rep).map(r=>({label:r.d[0],value:r.m[0]}));
    cache[key]={at:new Date(),R,tot,daily,channels:list(a[2]),pages:list(a[3]),devices:list(a[4]),sources:list(b[0]),cities:list(b[1]),events:list(b[2])};
  }catch(e){
    err=e.message==='expirou'?'':e.message==='sem-acesso'
      ?'Essa conta Google não tem acesso ao Analytics do site. Desconecte e entre com a conta que administra o Google Analytics.'
      :'Não foi possível carregar os dados do Google Analytics. Tente atualizar.';
  }
  loading=false;
  if(pref.period===key) render();
}

/* ---------- componentes ---------- */
function tabs(list,cur,onPick,label){
  return h('div',{class:'filter',role:'group','aria-label':label},
    list.map(x=>h('button',{type:'button','aria-pressed':String(x.id===cur),onclick:()=>onPick(x.id)},x.name)));
}
function delta(c,p,fmt){
  if(!(p>0)) return h('span',{class:'mt-delta flat'},c>0?'novo no período':'—');
  const v=(c-p)/p, up=v>=0, good=up;
  if(Math.abs(v)<0.005) return h('span',{class:'mt-delta flat'},'= igual ao período anterior');
  return h('span',{class:'mt-delta '+(good?'up':'down'),title:'Período anterior: '+(fmt||num)(p)},
    (up?'▲ ':'▼ ')+Math.abs(v*100).toLocaleString('pt-BR',{maximumFractionDigits:0})+'% vs. anterior');
}
function kpi(label,cur,prev,fmt,hint){
  return h('div',{class:'mt-kpi'},
    h('div',{class:'tile-label',title:hint||''},label),
    h('div',{class:'mt-kpi-val'},fmt(cur)),
    delta(cur,prev,fmt));
}
function barList(title,items,fmt,opts){
  opts=opts||{};
  const total=items.reduce((s,x)=>s+x.value,0), max=Math.max(1,...items.map(x=>x.value));
  return h('section',{class:'mt-panel'+(opts.wide?' wide':'')},
    h('h3',{class:'mt-panel-title'},title),
    items.length?h('ol',{class:'mt-bars'},items.map(x=>h('li',{title:x.label+': '+fmt(x.value)},
      h('div',{class:'mt-bar-row'},
        h('span',{class:'mt-bar-label'},opts.label?opts.label(x.label):x.label),
        h('span',{class:'mt-bar-val'},fmt(x.value),opts.share&&total?h('small',null,' · '+pct(x.value/total)):null)),
      h('div',{class:'mt-bar'},h('span',{style:'width:'+(x.value/max*100).toFixed(1)+'%'})))))
    :h('p',{class:'mt-empty'},opts.empty||'Sem dados no período.'));
}
const CHANNEL_PT={'Organic Search':'Busca orgânica','Direct':'Direto','Organic Social':'Redes sociais','Paid Social':'Redes sociais pagas','Paid Search':'Busca paga','Referral':'Outros sites','Email':'E-mail','Unassigned':'Não identificado','Display':'Display','Organic Video':'Vídeo orgânico','Paid Video':'Vídeo pago','Cross-network':'Várias redes','Organic Shopping':'Shopping orgânico','Paid Other':'Outros pagos','SMS':'SMS','Affiliates':'Afiliados','Mobile Push Notifications':'Notificações push'};
const DEVICE_PT={desktop:'Computador',mobile:'Celular',tablet:'Tablet','smart tv':'TV'};
const SRC_PT={'(direct)':'Direto (digitou o endereço)','(not set)':'Não identificado'};

/* Gráfico de linha com cruz e dica ao passar o mouse. */
function lineChart(daily,idx,label){
  const box=h('div',{class:'mt-chart'});
  const tip=h('div',{class:'mt-tip',hidden:true});
  box.append(tip);
  const draw=()=>{
    box.querySelectorAll('svg').forEach(s=>s.remove());
    const W=Math.max(320,box.clientWidth||800), H=240, L=44, Rr=12, T=12, B=28;
    const vals=daily.map(d=>d.v[idx]); const maxV=Math.max(...vals,0);
    const step=niceStep(maxV/4), top=Math.max(step*4,step*Math.ceil(maxV/step))||4;
    const x=i=>L+(daily.length<2?0:(W-L-Rr)*i/(daily.length-1)), y=v=>T+(H-T-B)*(1-v/top);
    const NS='http://www.w3.org/2000/svg', el=(t,a)=>{ const e=document.createElementNS(NS,t); for(const k in a) e.setAttribute(k,a[k]); return e; };
    const svg=el('svg',{viewBox:'0 0 '+W+' '+H,width:W,height:H,role:'img','aria-label':label+' por dia'});
    for(let g=0;g<=top;g+=step){
      svg.append(el('line',{x1:L,x2:W-Rr,y1:y(g),y2:y(g),class:'mt-gl'}));
      const t=el('text',{x:L-8,y:y(g)+4,class:'mt-axis','text-anchor':'end'}); t.textContent=num(g); svg.append(t);
    }
    const ticks=daily.length<=8?daily.map((_,i)=>i):[0,Math.round((daily.length-1)/3),Math.round(2*(daily.length-1)/3),daily.length-1];
    ticks.forEach(i=>{ const t=el('text',{x:x(i),y:H-8,class:'mt-axis','text-anchor':i===0?'start':i===daily.length-1?'end':'middle'}); t.textContent=fmtDay(daily[i].date); svg.append(t); });
    const pts=daily.map((d,i)=>x(i)+','+y(d.v[idx]));
    svg.append(el('polygon',{points:x(0)+','+y(0)+' '+pts.join(' ')+' '+x(daily.length-1)+','+y(0),class:'mt-area'}));
    svg.append(el('polyline',{points:pts.join(' '),class:'mt-line'}));
    const cross=el('line',{y1:T,y2:H-B,class:'mt-cross',visibility:'hidden'}), dot=el('circle',{r:5,class:'mt-dot',visibility:'hidden'});
    svg.append(cross,dot);
    const hit=el('rect',{x:L,y:0,width:W-L-Rr,height:H,fill:'transparent'});
    const show=ev=>{
      const r=svg.getBoundingClientRect(), px=(ev.clientX-r.left)*(W/r.width);
      const i=Math.max(0,Math.min(daily.length-1,Math.round((px-L)/((W-L-Rr)/Math.max(1,daily.length-1)))));
      const d=daily[i], cx=x(i), cy=y(d.v[idx]);
      cross.setAttribute('x1',cx); cross.setAttribute('x2',cx); cross.setAttribute('visibility','visible');
      dot.setAttribute('cx',cx); dot.setAttribute('cy',cy); dot.setAttribute('visibility','visible');
      const [yy,mm,dd]=d.date.split('-'), wd=new Date(+yy,mm-1,+dd).toLocaleDateString('pt-BR',{weekday:'short'});
      tip.replaceChildren(h('b',null,wd.replace('.','')+', '+dd+'/'+mm),
        ...SERIES.map((s,k)=>h('div',{class:k===idx?'on':''},h('span',null,s.name),h('strong',null,num(d.v[k])))));
      tip.hidden=false;
      const bx=cx*(r.width/W), left=Math.min(Math.max(bx+12,0),r.width-tip.offsetWidth-4);
      tip.style.left=(bx+12+tip.offsetWidth>r.width?bx-tip.offsetWidth-12:left)+'px';
      tip.style.top=Math.max(0,cy*(r.height/H)-tip.offsetHeight/2)+'px';
    };
    hit.addEventListener('mousemove',show);
    hit.addEventListener('mouseleave',()=>{ tip.hidden=true; cross.setAttribute('visibility','hidden'); dot.setAttribute('visibility','hidden'); });
    svg.append(hit);
    box.prepend(svg);
  };
  box._draw=draw;
  return box;
}
function niceStep(v){ if(!(v>0)) return 1; const p=Math.pow(10,Math.floor(Math.log10(v))), f=v/p; return (f<=1?1:f<=2?2:f<=5?5:10)*p; }
let resizeT=null;
window.addEventListener('resize',()=>{ if(!active) return; clearTimeout(resizeT); resizeT=setTimeout(()=>document.querySelectorAll('#mt-root .mt-chart').forEach(c=>c._draw&&c._draw()),150); });

/* ---------- telas ---------- */
function connectCard(){
  return h('section',{class:'mt-connect'},
    h('div',{class:'mt-connect-ico',html:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>'}),
    h('h2',null,'Conectar o Google Analytics'),
    h('p',null,'Entre com a conta Google que administra o Analytics do rmnd.com.br e autorize a leitura. A conexão fica salva neste navegador por cerca de 1 hora; depois é só clicar em Reconectar.'),
    err?h('p',{class:'mt-err'},err):null,
    h('button',{type:'button',class:'btn btn-primary',onclick:connect},token?'Reconectar':'Conectar Google Analytics'),
    h('p',{class:'mt-fine'},'Se aparecer o aviso "O Google não verificou este app", clique em Avançado → Acessar. É o próprio sistema da REMIND pedindo só leitura.'));
}
function siteView(){
  if(!tokenOk()) return [connectCard()];
  const d=cache[pref.period];
  const bar=h('div',{class:'mt-bar-top'},
    tabs(PERIODS,pref.period,id=>{ pref.period=id; savePref(); if(!cache[id]) load(); else render(); },'Período'),
    h('span',{class:'spacer'}),
    h('button',{type:'button',class:'btn btn-sm',disabled:loading,onclick:()=>{ delete cache[pref.period]; load(); }},loading?'Atualizando…':'Atualizar'),
    h('button',{type:'button',class:'btn btn-sm btn-ghost',onclick:disconnect},'Desconectar'));
  if(err) return [bar,h('p',{class:'mt-err'},err)];
  if(!d) return [bar,h('p',{class:'mt-empty big'},'Carregando dados do Google Analytics…')];
  const c=d.tot.cur, p=d.tot.prev, idx=Math.max(0,SERIES.findIndex(s=>s.id===pref.series));
  const noData=!(c.sessions>0);
  const chart=lineChart(d.daily,idx,SERIES[idx].name);
  requestAnimationFrame(()=>chart._draw());
  return [bar,
    noData?h('p',{class:'mt-notice'},'Ainda sem acessos registrados neste período. A tag do Google Analytics entrou no site em '+fmtDay(GA.since)+'/'+GA.since.slice(0,4)+'; os números aparecem aqui conforme as visitas chegam (o GA pode levar algumas horas para processar).'):null,
    h('div',{class:'mt-kpis'},
      kpi('Usuários',c.activeUsers,p.activeUsers,num,'Pessoas que visitaram o site'),
      kpi('Novos usuários',c.newUsers,p.newUsers,num,'Primeira visita'),
      kpi('Sessões',c.sessions,p.sessions,num,'Visitas'),
      kpi('Visualizações',c.screenPageViews,p.screenPageViews,num,'Páginas vistas'),
      kpi('Engajamento',c.engagementRate,p.engagementRate,pct,'Sessões com mais de 10 s, conversão ou 2+ páginas'),
      kpi('Tempo médio',c.averageSessionDuration,p.averageSessionDuration,dur,'Duração média da sessão'),
      kpi('Conversões',c.keyEvents,p.keyEvents,num,'Eventos principais marcados no GA4')),
    h('section',{class:'mt-panel wide'},
      h('div',{class:'mt-panel-head'},h('h3',{class:'mt-panel-title'},SERIES[idx].name+' por dia'),
        tabs(SERIES,SERIES[idx].id,id=>{ pref.series=id; savePref(); render(); },'Métrica do gráfico')),
      chart),
    h('div',{class:'mt-grid'},
      barList('De onde vêm as visitas',d.channels,num,{share:true,label:l=>CHANNEL_PT[l]||l}),
      barList('Sites e redes de origem',d.sources,num,{share:true,label:l=>SRC_PT[l]||l}),
      barList('Páginas mais vistas',d.pages,num,{label:l=>l==='/'?'Página inicial (/)':l}),
      barList('Dispositivos',d.devices,num,{share:true,label:l=>DEVICE_PT[l]||l}),
      barList('Cidades',d.cities,num,{label:l=>l==='(not set)'?'Não identificada':l}),
      barList('Conversões por evento',d.events,num,{empty:'Nenhuma conversão no período. Para contar cliques no WhatsApp ou envios de formulário, marque esses eventos como "evento principal" no GA4.'})),
    h('p',{class:'mt-fine'},'Fonte: Google Analytics 4 · '+fmtDay(d.R.cur.startDate)+' a '+fmtDay(d.R.cur.endDate)+', comparado com '+fmtDay(d.R.prev.startDate)+' a '+fmtDay(d.R.prev.endDate)+' · atualizado às '+d.at.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}))];
}
const SOON={
  ads:{title:'Anúncios (Meta Ads)',what:['Investimento, alcance e impressões','Cliques, CTR e custo por clique','Leads e custo por lead por campanha'],how:'Conecta pela Meta (Business Suite + app no Meta for Developers).'},
  instagram:{title:'Instagram',what:['Seguidores e crescimento','Alcance e visitas ao perfil','Posts e Reels com melhor desempenho'],how:'Conecta pela Meta, junto com os anúncios (Instagram profissional ligado à página do Facebook).'},
  linkedin:{title:'LinkedIn',what:['Seguidores da página','Impressões e engajamento','Posts com melhor desempenho'],how:'Exige aprovação do LinkedIn para a API de páginas (alguns dias).'}
};
function soonView(id){
  const s=SOON[id];
  return [h('section',{class:'mt-connect'},
    h('h2',null,s.title),
    h('p',{class:'mt-badge'},'Ainda não conectado'),
    h('ul',{class:'mt-list'},s.what.map(w=>h('li',null,w))),
    h('p',{class:'mt-fine'},s.how))];
}
function render(){
  const r=root(); if(!r) return;
  const t=document.getElementById('mt-tabs');
  if(t) t.replaceChildren(...tabs(CHANNELS,pref.ch,id=>{ pref.ch=id; savePref(); render(); if(id==='site'&&tokenOk()&&!cache[pref.period]&&!loading) load(); },'Canal').childNodes);
  note(pref.ch==='site'&&tokenOk()&&loading?'Carregando…':'');
  r.replaceChildren(...(pref.ch==='site'?siteView():soonView(pref.ch)).filter(Boolean));
}

A.onLeave.push(()=>{ active=false; });
function onRoute(v){
  if(v!=='metricas'){ active=false; return; }
  active=true; render();
  if(pref.ch==='site'&&tokenOk()&&!cache[pref.period]&&!loading) load();
}
A.onRoute.push(onRoute);
if(A.route) onRoute(A.route.view);   // sistema aberto direto em #metricas
})();
