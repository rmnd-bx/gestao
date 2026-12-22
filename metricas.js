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
  {id:'lp',name:'LP Livro'},
  {id:'ads',name:'Anúncios'},
  {id:'instagram',name:'Instagram'},
  {id:'linkedin',name:'LinkedIn'}
];
const PERIODS=[{id:'7',name:'7 dias'},{id:'28',name:'28 dias'},{id:'90',name:'90 dias'},{id:'mes',name:'Este mês'}];
const SERIES=[{id:'activeUsers',name:'Usuários'},{id:'sessions',name:'Sessões'},{id:'screenPageViews',name:'Visualizações'}];

let pref={ch:'site',period:'28',series:'activeUsers',igPeriod:'28',igSeries:'reach',adPeriod:'28',adSeries:'spend',adAcct:'',lpPeriod:'28',lpSeries:'activeUsers',liPeriod:'28',liSeries:'impressions'};
try{ Object.assign(pref,JSON.parse(localStorage.getItem(PKEY)||'{}')); }catch(e){}
const savePref=()=>{ try{ localStorage.setItem(PKEY,JSON.stringify(pref)); }catch(e){} };

let token=null;
try{ const t=JSON.parse(localStorage.getItem(TKEY)||'null'); if(t&&(t.rt||t.exp>Date.now()+60000)) token=t; }catch(e){}
// Ponte na Cloudflare (worker/linkedin-proxy.js): guarda os segredos e renova os acessos.
const BRIDGE=window.LI_PROXY||'https://remind-linkedin.polished-shape-15df.workers.dev';
let cache={}, loading=false, err='', active=false;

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
const pct=v=>((+v||0)*100).toLocaleString('pt-BR',{maximumFractionDigits:1})+'%';
const dur=s=>{ s=Math.round(+s||0); const m=Math.floor(s/60); return m+'min '+pad(s%60)+'s'; };

/* ---------- Google: login e API ---------- */
// Login do Google pela ponte: volta com acesso + renovação (cifrada), então não precisa reconectar.
function connect(){ location.href=BRIDGE+'/google/login?return='+encodeURIComponent(location.origin+location.pathname+'#metricas'); }
function gaFromRoute(sub){
  if(!sub||!/^ga(_err)?=/.test(sub)) return false;
  const q=new URLSearchParams(sub);
  if(q.get('ga')){ token={access:q.get('ga'),exp:Date.now()+(+q.get('gexp')||3600)*1000,rt:q.get('grt')||''}; err=''; cache={}; try{ localStorage.setItem(TKEY,JSON.stringify(token)); }catch(e){} }
  else err=q.get('ga_err')||'Login não concluído.';
  pref.ch='site'; savePref();
  history.replaceState(null,'','#metricas');
  return true;
}
let gaRefreshing=null;
// Garante um acesso válido: renova pela ponte quando venceu.
async function gaFresh(){
  if(token&&token.exp>Date.now()+60000) return true;
  if(!token||!token.rt) return false;
  if(!gaRefreshing) gaRefreshing=(async()=>{
    try{
      const r=await fetch(BRIDGE+'/google/refresh',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({rt:token.rt})});
      const j=await r.json().catch(()=>({}));
      if(!j.access_token){ if(r.status===401){ token=null; try{ localStorage.removeItem(TKEY); }catch(e){} } return false; }
      token={...token,access:j.access_token,exp:Date.now()+(+j.expires_in||3600)*1000};
      try{ localStorage.setItem(TKEY,JSON.stringify(token)); }catch(e){}
      return true;
    }catch(e){ return false; }
    finally{ gaRefreshing=null; }
  })();
  return gaRefreshing;
}
function disconnect(){
  token=null; cache={}; lp.cache={}; try{ localStorage.removeItem(TKEY); }catch(e){}
  render();
}
const tokenOk=()=>!!token&&(!!token.rt||token.exp>Date.now()+30000);

async function batch(requests,retry,prop){
  if(!(await gaFresh())){ token=null; throw new Error('expirou'); }
  const r=await fetch('https://analyticsdata.googleapis.com/v1beta/properties/'+(prop||GA.property)+':batchRunReports',{
    method:'POST',headers:{'Authorization':'Bearer '+token.access,'Content-Type':'application/json'},
    body:JSON.stringify({requests})
  });
  if(r.status===401){ if(!retry&&token&&token.rt){ token.exp=0; return batch(requests,true,prop); } token=null; try{ localStorage.removeItem(TKEY); }catch(e){} throw new Error('expirou'); }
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
function delta(c,p,fmt,invert){
  if(!(p>0)) return h('span',{class:'mt-delta flat'},c>0?'novo no período':'—');
  if(invert&&!(c>0)) return h('span',{class:'mt-delta flat'},'—');
  const v=(c-p)/p, up=v>=0, good=invert?!up:up;
  if(Math.abs(v)<0.005) return h('span',{class:'mt-delta flat'},'= igual ao período anterior');
  return h('span',{class:'mt-delta '+(good?'up':'down'),title:'Período anterior: '+(fmt||num)(p)},
    (up?'▲ ':'▼ ')+Math.abs(v*100).toLocaleString('pt-BR',{maximumFractionDigits:0})+'% vs. anterior');
}
function kpi(label,cur,prev,fmt,hint,invert){
  return h('div',{class:'mt-kpi'},
    h('div',{class:'tile-label',title:hint||''},label),
    h('div',{class:'mt-kpi-val'},fmt(cur)),
    delta(cur,prev,fmt,invert));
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
function lineChart(daily,idx,label,ser){
  ser=ser||SERIES;
  const box=h('div',{class:'mt-chart'});
  const tip=h('div',{class:'mt-tip',hidden:true});
  box.append(tip);
  const draw=()=>{
    box.querySelectorAll('svg').forEach(s=>s.remove());
    const W=Math.max(320,box.clientWidth||800), H=240, L=44, Rr=12, T=12, B=28;
    const vals=daily.map(d=>d.v[idx]); const maxV=Math.max(...vals,0);
    let step=niceStep(maxV/4); if(step<1&&vals.every(v=>Number.isInteger(v))) step=1;   // contagens: sem 0,5 repetido no eixo
    const top=Math.max(step*4,step*Math.ceil(maxV/step))||4;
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
        ...ser.map((s,k)=>h('div',{class:k===idx?'on':''},h('span',null,s.name),h('strong',null,(s.fmt||num)(d.v[k])))));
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
    h('p',null,'Entre com a conta Google que administra o Analytics do rmnd.com.br e autorize a leitura. A conexão fica salva neste navegador e se renova sozinha.'),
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
/* ---------- LP do livro Branding & Vendas (mesmo GA4 do site, filtrado pelo endereço da página) ---------- */
const LPG={path:'/livrobrandingevendas',url:'https://www.rmnd.com.br/livrobrandingevendas/',checkout:/seguro\.rmnd\.com\.br/i,wa:/wa\.me|whatsapp/i};
const lp={cache:{},loading:false,err:''};
const lpPage={filter:{fieldName:'pagePath',stringFilter:{matchType:'BEGINS_WITH',value:LPG.path}}};
const lpEv=name=>({andGroup:{expressions:[lpPage,{filter:{fieldName:'eventName',stringFilter:{matchType:'EXACT',value:name}}}]}});
async function lpLoad(){
  if(!tokenOk()){ render(); return; }
  const key=pref.lpPeriod;
  lp.loading=true; lp.err=''; render();
  const R=ranges(key);
  const TOT=['activeUsers','newUsers','sessions','screenPageViews','engagementRate','userEngagementDuration'];
  const f={dimensionFilter:lpPage};
  try{
    const [a,b]=await Promise.all([
      batch([
        {dateRanges:[{...R.cur,name:'cur'},{...R.prev,name:'prev'}],metrics:TOT.map(name=>({name})),...f},
        {dateRanges:[R.cur],dimensions:[{name:'date'}],metrics:SERIES.map(s=>({name:s.id})),orderBys:[{dimension:{dimensionName:'date'}}],limit:400,...f},
        top('sessionDefaultChannelGroup','activeUsers',R,10,f),
        top('sessionSource','activeUsers',R,10,f),
        top('sessionCampaignName','activeUsers',R,10,f)
      ]),
      batch([
        {dateRanges:[{...R.cur,name:'cur'},{...R.prev,name:'prev'}],dimensions:[{name:'linkUrl'}],metrics:[{name:'eventCount'},{name:'activeUsers'}],dimensionFilter:lpEv('click'),limit:50},
        {dateRanges:[{...R.cur,name:'cur'},{...R.prev,name:'prev'}],metrics:[{name:'activeUsers'}],dimensionFilter:lpEv('scroll')},
        top('deviceCategory','activeUsers',R,5,f),
        top('city','activeUsers',R,8,f),
        top('pagePath','screenPageViews',R,5,f)
      ])
    ]);
    const tot={cur:{},prev:{}};
    rows(a[0]).forEach(r=>{ const k=r.d[0]==='prev'?'prev':'cur'; TOT.forEach((m,i)=>tot[k][m]=r.m[i]); });
    const byDay={}; rows(a[1]).forEach(r=>{ byDay[r.d[0]]=r.m; });
    const daily=[]; for(let d=new Date(R.cur.startDate+'T00:00');ymd(d)<=R.cur.endDate;d=addDays(d,1)){ const k=ymd(d); daily.push({date:k,v:byDay[k.replace(/-/g,'')]||[0,0,0]}); }
    const list=rep=>rows(rep).map(r=>({label:r.d[0],value:r.m[0]}));
    // Cliques de saída: checkout (seguro.rmnd.com.br) e WhatsApp, separados por período.
    const clk={cur:{checkout:0,checkoutU:0,wa:0,waU:0},prev:{checkout:0,checkoutU:0,wa:0,waU:0}}, links={};
    rows(b[0]).forEach(r=>{ const k=r.d[1]==='prev'?'prev':'cur', u=r.d[0]||'', t=LPG.checkout.test(u)?'checkout':LPG.wa.test(u)?'wa':null;
      if(t){ clk[k][t]+=r.m[0]; clk[k][t+'U']+=r.m[1]; }
      if(k==='cur') links[u]=(links[u]||0)+r.m[0]; });
    const scroll={cur:0,prev:0}; rows(b[1]).forEach(r=>{ scroll[r.d[0]==='prev'?'prev':'cur']=r.m[0]; });
    lp.cache[key]={at:new Date(),R,tot,daily,clk,scroll,
      links:Object.entries(links).map(([label,value])=>({label,value})).sort((x,y)=>y.value-x.value).slice(0,10),
      channels:list(a[2]),sources:list(a[3]),campaigns:list(a[4]).filter(x=>x.label&&x.label!=='(not set)'&&x.label!=='(direct)'&&x.label!=='(organic)'&&x.label!=='(referral)'),
      devices:list(b[2]),cities:list(b[3]),paths:list(b[4])};
  }catch(e){
    lp.err=e.message==='expirou'?'':e.message==='sem-acesso'
      ?'Essa conta Google não tem acesso ao Analytics do site. Desconecte na aba Site e entre com a conta que administra o Google Analytics.'
      :'Não foi possível carregar os dados da LP. Tente atualizar.';
  }
  lp.loading=false;
  if(pref.lpPeriod===key) render();
}
function lpLinkLabel(u){
  if(LPG.checkout.test(u)) return 'Checkout (comprar o livro)';
  if(LPG.wa.test(u)) return 'WhatsApp';
  return u.replace(/^https?:\/\/(www\.)?/,'').replace(/\?.*$/,'').replace(/\/$/,'')||u;
}
function lpView(){
  if(!tokenOk()) return [connectCard()];
  const d=lp.cache[pref.lpPeriod];
  const bar=h('div',{class:'mt-bar-top'},
    tabs(PERIODS,pref.lpPeriod,id=>{ pref.lpPeriod=id; savePref(); if(!lp.cache[id]) lpLoad(); else render(); },'Período'),
    h('span',{class:'spacer'}),
    h('a',{class:'btn btn-sm btn-ghost',href:LPG.url,target:'_blank',rel:'noopener noreferrer'},'Abrir a LP'),
    h('button',{type:'button',class:'btn btn-sm',disabled:lp.loading,onclick:()=>{ delete lp.cache[pref.lpPeriod]; lpLoad(); }},lp.loading?'Atualizando…':'Atualizar'));
  if(lp.err) return [bar,h('p',{class:'mt-err'},lp.err)];
  if(!d) return [bar,h('p',{class:'mt-empty big'},'Carregando dados da LP…')];
  const c=d.tot.cur, p=d.tot.prev, idx=Math.max(0,SERIES.findIndex(s=>s.id===pref.lpSeries));
  const avg=t=>t.activeUsers>0?t.userEngagementDuration/t.activeUsers:0;
  const rate=(n,t)=>t>0?n/t:0;
  const chart=lineChart(d.daily,idx,SERIES[idx].name);
  requestAnimationFrame(()=>chart._draw());
  // Funil: visitou → leu até o fim → clicou para comprar.
  const steps=[['Visitaram a LP',c.activeUsers],['Rolaram até o fim (90%)',d.scroll.cur],['Clicaram em comprar',d.clk.cur.checkoutU]];
  const funnel=h('section',{class:'mt-panel'},
    h('h3',{class:'mt-panel-title'},'Funil da LP (pessoas)'),
    h('ol',{class:'mt-bars'},steps.map(([l,v])=>h('li',{title:l+': '+num(v)},
      h('div',{class:'mt-bar-row'},h('span',{class:'mt-bar-label'},l),h('span',{class:'mt-bar-val'},num(v),c.activeUsers?h('small',null,' · '+pct(rate(v,c.activeUsers))):null)),
      h('div',{class:'mt-bar'},h('span',{style:'width:'+(c.activeUsers?Math.min(100,v/c.activeUsers*100):0).toFixed(1)+'%'}))))));
  return [bar,
    !(c.activeUsers>0)?h('p',{class:'mt-notice'},'Ainda sem visitas registradas na LP neste período. O GA pode levar algumas horas para processar os acessos.'):null,
    h('div',{class:'mt-kpis'},
      kpi('Visitantes',c.activeUsers,p.activeUsers,num,'Pessoas que abriram a LP'),
      kpi('Novos visitantes',c.newUsers,p.newUsers,num,'Primeira visita ao site'),
      kpi('Visualizações',c.screenPageViews,p.screenPageViews,num,'Vezes que a LP foi aberta'),
      kpi('Engajamento',c.engagementRate,p.engagementRate,pct,'Sessões com mais de 10 s, conversão ou 2+ páginas'),
      kpi('Tempo médio na LP',avg(c),avg(p),dur,'Tempo de engajamento por visitante'),
      kpi('Cliques em comprar',d.clk.cur.checkout,d.clk.prev.checkout,num,'Cliques nos botões que levam ao checkout (seguro.rmnd.com.br)'),
      kpi('Taxa de clique em comprar',rate(d.clk.cur.checkoutU,c.activeUsers),rate(d.clk.prev.checkoutU,p.activeUsers),pct,'Visitantes que clicaram em comprar ÷ visitantes'),
      kpi('Cliques no WhatsApp',d.clk.cur.wa,d.clk.prev.wa,num,'Cliques nos botões de WhatsApp da LP')),
    h('section',{class:'mt-panel wide'},
      h('div',{class:'mt-panel-head'},h('h3',{class:'mt-panel-title'},SERIES[idx].name+' por dia'),
        tabs(SERIES,SERIES[idx].id,id=>{ pref.lpSeries=id; savePref(); render(); },'Métrica do gráfico')),
      chart),
    h('div',{class:'mt-grid'},
      funnel,
      barList('Cliques de saída',d.links,num,{label:lpLinkLabel,empty:'Nenhum clique em links de saída no período.'}),
      barList('De onde vêm as visitas',d.channels,num,{share:true,label:l=>CHANNEL_PT[l]||l}),
      barList('Sites e redes de origem',d.sources,num,{share:true,label:l=>SRC_PT[l]||l}),
      barList('Campanhas (UTM)',d.campaigns,num,{share:true,empty:'Nenhuma campanha identificada. Links de anúncios com utm_campaign aparecem aqui.'}),
      barList('Dispositivos',d.devices,num,{share:true,label:l=>DEVICE_PT[l]||l}),
      barList('Cidades',d.cities,num,{label:l=>l==='(not set)'?'Não identificada':l})),
    h('p',{class:'mt-fine'},'Fonte: Google Analytics 4, só a página '+LPG.path+'/ · '+fmtDay(d.R.cur.startDate)+' a '+fmtDay(d.R.cur.endDate)+', comparado com '+fmtDay(d.R.prev.startDate)+' a '+fmtDay(d.R.prev.endDate)+' · cliques e rolagem vêm da medição automática do GA4 · atualizado às '+d.at.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}))];
}
/* ---------- Instagram (Graph API da Meta, pelo Login do Facebook para Empresas) ---------- */
const META={appId:'1135755842699032',configId:'1964952181554858',v:'v22.0'};
const IGKEY='remind-ig-token';
const IG_PERIODS=[{id:'7',name:'7 dias'},{id:'14',name:'14 dias'},{id:'28',name:'28 dias'}];
const IG_SERIES=[{id:'reach',name:'Alcance'},{id:'follows',name:'Novos seguidores'}];
const ig={token:null,acct:null,cache:{},loading:false,err:'',sdk:null,checked:false};
try{ const t=JSON.parse(localStorage.getItem(IGKEY)||'null'); if(t&&t.exp>Date.now()+60000) ig.token=t; }catch(e){}
const igOk=()=>ig.token&&ig.token.exp>Date.now()+30000;
function loadFb(){
  if(window.FB&&FB.login) return Promise.resolve();
  if(ig.sdk) return ig.sdk;
  ig.sdk=new Promise((res,rej)=>{
    window.fbAsyncInit=()=>{ FB.init({appId:META.appId,cookie:false,xfbml:false,version:META.v}); res(); };
    const s=document.createElement('script'); s.src='https://connect.facebook.net/pt_BR/sdk.js'; s.async=true; s.crossOrigin='anonymous';
    s.onerror=()=>{ ig.sdk=null; rej(new Error('sdk')); };
    document.head.appendChild(s);
  });
  return ig.sdk;
}
function igStore(){ try{ localStorage.setItem(IGKEY,JSON.stringify(ig.token)); }catch(e){} }
function igSave(a){ ig.token={access:a.accessToken,exp:Date.now()+(+a.expiresIn||3600)*1000}; igStore(); igLong(); }
// O login da Meta no navegador dura 1–2 h; a ponte troca por um acesso de 60 dias.
async function igLong(){
  if(!ig.token||ig.token.long) return;
  try{
    const r=await fetch(BRIDGE+'/meta/exchange',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:ig.token.access})});
    const j=await r.json().catch(()=>({}));
    if(j.access_token){ ig.token={access:j.access_token,exp:Date.now()+(+j.expires_in||5184000)*1000,long:true}; igStore(); }
  }catch(e){}
}
function igConnect(){
  const go=()=>FB.login(r=>{
    if(r&&r.authResponse&&r.authResponse.accessToken){ igSave(r.authResponse); ig.err=''; ad.err=''; ig.acct=null; ig.cache={}; ad.accts=null; ad.cache={}; autoLoad(); window.dispatchEvent(new Event('mt-meta')); }
    else { ig.err=ad.err='Login não concluído.'; render(); }
  },{config_id:META.configId});
  if(window.FB&&FB.login) go();   // precisa ser no clique, senão o navegador bloqueia a janela
  else loadFb().then(()=>{ toast('Clique de novo em Conectar Instagram'); render(); },()=>toast('Não foi possível carregar o login do Facebook'));
}
// Se a pessoa já autorizou o app e está logada no Facebook, recupera o acesso sem janela.
function igSilent(){
  if(ig.checked||igOk()) return; ig.checked=true;
  loadFb().then(()=>FB.getLoginStatus(r=>{ if(r&&r.status==='connected'&&r.authResponse){ igSave(r.authResponse); autoLoad(); } else render(); }),()=>{});
}
function igDisconnect(){ ig.token=null; ig.acct=null; ig.cache={}; ad.accts=null; ad.cache={}; try{ localStorage.removeItem(IGKEY); }catch(e){} render(); }
async function graph(path,params){
  const q=new URLSearchParams({...(params||{}),access_token:ig.token.access});
  const r=await fetch('https://graph.facebook.com/'+META.v+'/'+path+'?'+q);
  const j=await r.json().catch(()=>({}));
  if(j.error){
    if(j.error.code===190){ ig.token=null; try{ localStorage.removeItem(IGKEY); }catch(e){} const e=new Error('expirou'); throw e; }
    const e=new Error(j.error.message||'graph'); e.code=j.error.code; throw e;
  }
  return j;
}
// Pede várias métricas juntas; se alguma não existir para a conta, pede uma a uma e ignora as que falharem.
async function igInsights(path,metrics,params){
  try{ return (await graph(path,{metric:metrics.join(','),...params})).data||[]; }
  catch(e){
    if(e.message==='expirou') throw e;
    const all=await Promise.allSettled(metrics.map(m=>graph(path,{metric:m,...params})));
    return all.flatMap(x=>x.status==='fulfilled'?(x.value.data||[]):[]);
  }
}
const IG_TOT=['reach','views','accounts_engaged','total_interactions','likes','comments','saves','shares','profile_links_taps'];
async function igLoad(){
  if(!igOk()){ render(); return; }
  const key=pref.igPeriod;
  ig.loading=true; ig.err=''; render();
  try{
    if(!ig.acct){
      const r=await graph('me/accounts',{fields:'name,instagram_business_account{id,username}',limit:100});
      const list=(r.data||[]).filter(p=>p.instagram_business_account);
      if(!list.length) throw new Error('sem-ig');
      const pick=list.find(p=>/remind/i.test(p.instagram_business_account.username||'')||/remind/i.test(p.name||''))||list[0];
      ig.acct={id:pick.instagram_business_account.id,page:pick.name};
    }
    const id=ig.acct.id;
    const prof=await graph(id,{fields:'username,name,profile_picture_url,followers_count,follows_count,media_count'});
    Object.assign(ig.acct,prof);
    const days=+key, now=Math.floor(Date.now()/1000);
    const cur={since:now-days*86400,until:now}, prev={since:now-2*days*86400,until:now-days*86400};
    const totals=async R=>{ const o={}; (await igInsights(id+'/insights',IG_TOT,{period:'day',metric_type:'total_value',...R})).forEach(m=>{ o[m.name]=m.total_value?+m.total_value.value||0:0; }); return o; };
    const [tc,tp,series,media]=await Promise.all([
      totals(cur), totals(prev),
      igInsights(id+'/insights',['reach','follower_count'],{period:'day',...cur}),
      graph(id+'/media',{fields:'id,caption,media_type,media_product_type,permalink,thumbnail_url,media_url,timestamp,like_count,comments_count',limit:50})
    ]);
    // Série diária: o end_time da Meta marca o fim do dia (horário do Pacífico) — o dia é o anterior.
    const byDay={};
    series.forEach(m=>(m.values||[]).forEach(v=>{ const d=ymd(new Date(Date.parse(v.end_time)-12*3600e3)); (byDay[d]=byDay[d]||[0,0])[m.name==='reach'?0:1]=+v.value||0; }));
    const daily=[]; for(let d=new Date((cur.since+86400)*1000);d<=new Date(now*1000);d=addDays(d,1)){ const k=ymd(d); daily.push({date:k,v:byDay[k]||[0,0]}); }
    const hasFollows=series.some(m=>m.name==='follower_count');
    // Posts do período (ou os mais recentes, se não houve post).
    const all=(media.data||[]);
    let posts=all.filter(m=>Date.parse(m.timestamp)>=cur.since*1000), recent=false;
    if(!posts.length){ posts=all.slice(0,6); recent=true; }
    posts=posts.slice(0,24);
    const ins=await Promise.all(posts.map(m=>igInsights(m.id+'/insights',['reach','saved','shares','views','total_interactions'],{}).catch(()=>[])));
    posts=posts.map((m,i)=>{ const o={}; ins[i].forEach(x=>{ o[x.name]=x.values&&x.values[0]?+x.values[0].value||0:(x.total_value?+x.total_value.value||0:0); }); return {...m,ins:o}; });
    posts.sort((a,b)=>(b.ins.reach||0)-(a.ins.reach||0));
    ig.cache[key]={at:new Date(),cur,prev,tc,tp,daily,hasFollows,posts,recent};
  }catch(e){
    ig.err=e.message==='expirou'?'':e.message==='sem-ig'
      ?'Nenhuma conta profissional do Instagram ligada às Páginas que você administra. No Instagram: Configurações → Tipo de conta e ferramentas → mudar para conta profissional, e ligue à Página REMIND.'
      :(e.code===10||e.code===200)?'A Meta negou uma permissão. Clique em Desconectar e conecte de novo marcando todas as permissões (Páginas e Instagram).'
      :'Não foi possível carregar os dados do Instagram ('+e.message+').';
  }
  ig.loading=false;
  if(pref.igPeriod===key) render();
}
const fmtTs=ts=>new Date(ts*1000).toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit'});
// Instagram e Anúncios usam o mesmo login da Meta: conectar um conecta os dois.
function metaConnectCard(kind){
  loadFb().catch(()=>{});   // deixa o SDK pronto para o clique abrir a janela
  const isAds=kind==='ads', err=isAds?ad.err:ig.err;
  return h('section',{class:'mt-connect'},
    h('div',{class:'mt-connect-ico '+(isAds?'ads':'ig'),html:isAds
      ?'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/></svg>'
      :'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor"/></svg>'}),
    h('h2',null,isAds?'Conectar os anúncios da Meta':'Conectar o Instagram'),
    h('p',null,isAds
      ?'Entre com o Facebook que tem acesso à conta de anúncios da REMIND e autorize o app "REMIND Gestão". O mesmo login também conecta o Instagram.'
      :'Entre com o Facebook que administra a Página REMIND e autorize o app "REMIND Gestão". Os dados vêm do Instagram profissional ligado à Página. O mesmo login também conecta os anúncios.'),
    err?h('p',{class:'mt-err'},err):null,
    h('button',{type:'button',class:'btn btn-primary',onclick:igConnect},ig.token?'Reconectar':isAds?'Conectar anúncios':'Conectar Instagram'),
    h('p',{class:'mt-fine'},'Na janela da Meta, deixe marcadas a Página REMIND e a conta do Instagram. Deixe marcadas a conta de anúncios também. O app está em modo de desenvolvimento: só quem tem função no app (Danilo e Vick) consegue conectar.'));
}
function igView(){
  if(!igOk()){ igSilent(); return [metaConnectCard('ig')]; }
  const d=ig.cache[pref.igPeriod], a=ig.acct||{};
  const bar=h('div',{class:'mt-bar-top'},
    a.username?h('a',{class:'mt-ig-prof',href:'https://www.instagram.com/'+a.username+'/',target:'_blank',rel:'noopener noreferrer'},
      a.profile_picture_url?h('img',{src:a.profile_picture_url,alt:'',referrerpolicy:'no-referrer'}):null,
      h('span',null,h('strong',null,'@'+a.username),h('small',null,num(a.followers_count)+' seguidores · '+num(a.media_count)+' posts'))):null,
    tabs(IG_PERIODS,pref.igPeriod,id=>{ pref.igPeriod=id; savePref(); if(!ig.cache[id]) igLoad(); else render(); },'Período'),
    h('span',{class:'spacer'}),
    h('button',{type:'button',class:'btn btn-sm',disabled:ig.loading,onclick:()=>{ delete ig.cache[pref.igPeriod]; igLoad(); }},ig.loading?'Atualizando…':'Atualizar'),
    h('button',{type:'button',class:'btn btn-sm btn-ghost',onclick:igDisconnect},'Desconectar'));
  if(ig.err) return [bar,h('p',{class:'mt-err'},ig.err)];
  if(!d) return [bar,h('p',{class:'mt-empty big'},'Carregando dados do Instagram…')];
  const c=d.tc, p=d.tp, idx=Math.max(0,IG_SERIES.findIndex(s=>s.id===pref.igSeries));
  const gained=d.daily.reduce((s,x)=>s+x.v[1],0);
  const chart=lineChart(d.daily,idx,IG_SERIES[idx].name,IG_SERIES);
  requestAnimationFrame(()=>chart._draw());
  const series=d.hasFollows?IG_SERIES:IG_SERIES.slice(0,1);
  return [bar,
    h('div',{class:'mt-kpis'},
      h('div',{class:'mt-kpi'},h('div',{class:'tile-label'},'Seguidores'),h('div',{class:'mt-kpi-val'},num(a.followers_count)),
        h('span',{class:'mt-delta '+(d.hasFollows?(gained>0?'up':'flat'):'flat')},d.hasFollows?(gained>0?'▲ +'+num(gained)+' no período':'sem novos no período'):'—')),
      kpi('Alcance',c.reach,p.reach,num,'Contas únicas que viram seus conteúdos'),
      kpi('Visualizações',c.views,p.views,num,'Vezes que os conteúdos foram vistos'),
      kpi('Contas engajadas',c.accounts_engaged,p.accounts_engaged,num,'Contas que interagiram'),
      kpi('Interações',c.total_interactions,p.total_interactions,num,'Curtidas, comentários, salvamentos, compartilhamentos e respostas'),
      kpi('Salvamentos',c.saves,p.saves,num),
      kpi('Cliques no link',c.profile_links_taps,p.profile_links_taps,num,'Toques nos links do perfil')),
    h('section',{class:'mt-panel wide'},
      h('div',{class:'mt-panel-head'},h('h3',{class:'mt-panel-title'},IG_SERIES[idx].name+' por dia'),
        series.length>1?tabs(series,IG_SERIES[idx].id,id=>{ pref.igSeries=id; savePref(); render(); },'Métrica do gráfico'):null),
      chart),
    h('div',{class:'mt-grid'},
      barList('Interações por tipo',[{label:'Curtidas',value:c.likes||0},{label:'Comentários',value:c.comments||0},{label:'Salvamentos',value:c.saves||0},{label:'Compartilhamentos',value:c.shares||0}].filter(x=>x.value>0),num,{share:true,empty:'Sem interações no período.'}),
      h('section',{class:'mt-panel mt-span2'},
        h('h3',{class:'mt-panel-title'},d.recent?'Posts mais recentes (nenhum post no período)':'Posts do período · por alcance'),
        d.posts.length?h('ol',{class:'mt-posts'},d.posts.slice(0,12).map(m=>{
          const img=m.media_type==='VIDEO'?m.thumbnail_url:(m.media_url||m.thumbnail_url);
          const kind=m.media_product_type==='REELS'?'Reels':m.media_type==='CAROUSEL_ALBUM'?'Carrossel':m.media_type==='VIDEO'?'Vídeo':'Foto';
          return h('li',null,h('a',{href:m.permalink,target:'_blank',rel:'noopener noreferrer',class:'mt-post'},
            h('div',{class:'mt-post-img'},img?h('img',{src:img,alt:'',loading:'lazy',referrerpolicy:'no-referrer'}):null,h('span',{class:'mt-post-kind'},kind)),
            h('div',{class:'mt-post-body'},
              h('p',{class:'mt-post-cap'},(m.caption||'Sem legenda').split('\n')[0]),
              h('div',{class:'mt-post-meta'},new Date(m.timestamp).toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit'})),
              h('dl',{class:'mt-post-stats'},
                h('div',null,h('dt',null,'Alcance'),h('dd',null,num(m.ins.reach))),
                h('div',null,h('dt',null,'Curtidas'),h('dd',null,num(m.like_count))),
                h('div',null,h('dt',null,'Coment.'),h('dd',null,num(m.comments_count))),
                h('div',null,h('dt',null,'Salvos'),h('dd',null,num(m.ins.saved))),
                h('div',null,h('dt',null,'Compart.'),h('dd',null,num(m.ins.shares)))))));
        })):h('p',{class:'mt-empty'},'Nenhum post encontrado.'))),
    h('p',{class:'mt-fine'},'Fonte: Instagram (Meta) · @'+(a.username||'')+' · '+fmtTs(d.cur.since)+' a '+fmtTs(d.cur.until)+', comparado com '+fmtTs(d.prev.since)+' a '+fmtTs(d.prev.until)+' · atualizado às '+d.at.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}))];
}
/* ---------- Anúncios (Marketing API da Meta, mesmo login do Instagram) ---------- */
const ad={accts:null,cache:{},loading:false,err:''};
const AD_SERIES=[{id:'spend',name:'Investimento'},{id:'clicks',name:'Cliques no link'},{id:'leads',name:'Leads'}];
const LEAD_TYPES=['onsite_conversion.lead_grouped','offsite_conversion.fb_pixel_lead','leadgen_grouped'];
const actionsOf=a=>{ const o={}; (a||[]).forEach(x=>{ o[x.action_type]=(o[x.action_type]||0)+(+x.value||0); }); return o; };
// "lead" já soma todos os tipos de lead; se não vier, soma os tipos conhecidos.
const leadsOf=o=>o.lead!=null?o.lead:LEAD_TYPES.reduce((s,k)=>s+(o[k]||0),0);
const convOf=o=>o['onsite_conversion.messaging_conversation_started_7d']||0;
function adRow(r){
  r=r||{}; const act=actionsOf(r.actions), spend=+r.spend||0, clicks=+r.inline_link_clicks||0, impressions=+r.impressions||0, leads=leadsOf(act), conv=convOf(act);
  return {spend,impressions,reach:+r.reach||0,clicks,leads,conv,ctr:impressions?clicks/impressions:0,cpc:clicks?spend/clicks:0,cpl:leads?spend/leads:0,cpm:impressions?spend/impressions*1000:0};
}
async function adLoad(){
  if(!igOk()){ render(); return; }
  ad.loading=true; ad.err=''; render();
  let key='';
  try{
    if(!ad.accts){
      const r=await graph('me/adaccounts',{fields:'name,account_id,account_status,currency',limit:200});
      ad.accts=(r.data||[]).sort((a,b)=>(a.name||'').localeCompare(b.name||'','pt-BR'));
      if(!ad.accts.length) throw new Error('sem-ads');
      if(!ad.accts.some(a=>a.id===pref.adAcct)){ pref.adAcct=(ad.accts.find(a=>/remind/i.test(a.name||''))||ad.accts[0]).id; savePref(); }
    }
    key=pref.adAcct+'|'+pref.adPeriod;
    const acct=pref.adAcct, R=ranges(pref.adPeriod), tr=x=>JSON.stringify({since:x.startDate,until:x.endDate});
    const F='spend,impressions,reach,inline_link_clicks,actions';
    const [c,p,days,camps]=await Promise.all([
      graph(acct+'/insights',{fields:F,time_range:tr(R.cur)}),
      graph(acct+'/insights',{fields:F,time_range:tr(R.prev)}),
      graph(acct+'/insights',{fields:'spend,inline_link_clicks,actions',time_range:tr(R.cur),time_increment:1,limit:400}),
      graph(acct+'/insights',{fields:'campaign_id,campaign_name,objective,'+F,level:'campaign',time_range:tr(R.cur),limit:100})
    ]);
    const byDay={}; (days.data||[]).forEach(x=>{ const r=adRow(x); byDay[x.date_start]=[r.spend,r.clicks,r.leads]; });
    const daily=[]; for(let d=new Date(R.cur.startDate+'T00:00');ymd(d)<=R.cur.endDate;d=addDays(d,1)){ const k=ymd(d); daily.push({date:k,v:byDay[k]||[0,0,0]}); }
    const campaigns=(camps.data||[]).map(x=>({id:x.campaign_id,name:x.campaign_name,objective:x.objective,...adRow(x)})).sort((a,b)=>b.spend-a.spend);
    ad.cache[key]={at:new Date(),R,cur:adRow((c.data||[])[0]),prev:adRow((p.data||[])[0]),daily,campaigns};
  }catch(e){
    ad.err=e.message==='expirou'?'':e.message==='sem-ads'
      ?'Nenhuma conta de anúncios encontrada para este Facebook. Confira se você tem acesso à conta de anúncios da REMIND no Gerenciador de Negócios.'
      :(e.code===10||e.code===200||e.code===272)?'A Meta negou o acesso aos anúncios. Clique em Desconectar e conecte de novo, autorizando também a conta de anúncios.'
      :'Não foi possível carregar os anúncios ('+e.message+').';
  }
  ad.loading=false;
  if(!key||pref.adAcct+'|'+pref.adPeriod===key) render();
}
function adView(){
  if(!igOk()){ igSilent(); return [metaConnectCard('ads')]; }
  const acct=(ad.accts||[]).find(a=>a.id===pref.adAcct);
  const cur=(acct&&acct.currency)||'BRL';
  const money=v=>(+v||0).toLocaleString('pt-BR',{style:'currency',currency:cur});
  const key=pref.adAcct+'|'+pref.adPeriod, d=ad.cache[key];
  const sel=ad.accts&&ad.accts.length>1?h('select',{class:'input mt-acct','aria-label':'Conta de anúncios',onchange:e=>{ pref.adAcct=e.target.value; savePref(); if(!ad.cache[pref.adAcct+'|'+pref.adPeriod]) adLoad(); else render(); }},
    ad.accts.map(a=>h('option',{value:a.id,selected:a.id===pref.adAcct?'':null},(a.name||a.account_id)+(a.account_status!==1?' (inativa)':'')))):
    acct?h('span',{class:'mt-acct-name'},acct.name):null;
  const bar=h('div',{class:'mt-bar-top'},sel,
    tabs(PERIODS,pref.adPeriod,id=>{ pref.adPeriod=id; savePref(); if(!ad.cache[pref.adAcct+'|'+id]) adLoad(); else render(); },'Período'),
    h('span',{class:'spacer'}),
    h('button',{type:'button',class:'btn btn-sm',disabled:ad.loading,onclick:()=>{ delete ad.cache[key]; adLoad(); }},ad.loading?'Atualizando…':'Atualizar'),
    h('button',{type:'button',class:'btn btn-sm btn-ghost',onclick:igDisconnect},'Desconectar'));
  if(ad.err) return [bar,h('p',{class:'mt-err'},ad.err)];
  if(!d) return [bar,h('p',{class:'mt-empty big'},'Carregando dados dos anúncios…')];
  const c=d.cur, p=d.prev, idx=Math.max(0,AD_SERIES.findIndex(s=>s.id===pref.adSeries));
  const ser=AD_SERIES.map(s=>s.id==='spend'?{...s,fmt:money}:s);
  const chart=lineChart(d.daily,idx,AD_SERIES[idx].name,ser);
  requestAnimationFrame(()=>chart._draw());
  const pctS=v=>(v*100).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2})+'%';
  return [bar,
    c.spend>0?null:h('p',{class:'mt-notice'},'Nenhum anúncio veiculado nesta conta no período.'),
    h('div',{class:'mt-kpis'},
      kpi('Investido',c.spend,p.spend,money),
      kpi('Alcance',c.reach,p.reach,num,'Pessoas únicas que viram os anúncios'),
      kpi('Impressões',c.impressions,p.impressions,num),
      kpi('Cliques no link',c.clicks,p.clicks,num),
      kpi('Custo por clique',c.cpc,p.cpc,v=>v>0?money(v):'—','Investido ÷ cliques no link',true),
      kpi('Leads',c.leads,p.leads,num,'Cadastros (formulário da Meta ou pixel no site)'),
      kpi('Custo por lead',c.cpl,p.cpl,v=>v>0?money(v):'—','Investido ÷ leads',true)),
    h('section',{class:'mt-panel wide'},
      h('div',{class:'mt-panel-head'},h('h3',{class:'mt-panel-title'},AD_SERIES[idx].name+' por dia'),
        tabs(AD_SERIES,AD_SERIES[idx].id,id=>{ pref.adSeries=id; savePref(); render(); },'Métrica do gráfico')),
      chart),
    h('section',{class:'mt-panel wide'},
      h('h3',{class:'mt-panel-title'},'Campanhas no período · por investimento'),
      d.campaigns.length?h('div',{class:'mt-table-wrap'},h('table',{class:'mt-table'},
        h('thead',null,h('tr',null,['Campanha','Investido','Impressões','Cliques','CTR','CPC','Leads','Custo/lead','Conversas'].map((t,i)=>h('th',{class:i?'num':''},t)))),
        h('tbody',null,d.campaigns.map(x=>h('tr',null,
          h('td',{class:'mt-camp'},x.name||'—'),
          h('td',{class:'num'},money(x.spend)),h('td',{class:'num'},num(x.impressions)),h('td',{class:'num'},num(x.clicks)),
          h('td',{class:'num'},pctS(x.ctr)),h('td',{class:'num'},x.clicks?money(x.cpc):'—'),
          h('td',{class:'num'},num(x.leads)),h('td',{class:'num'},x.leads?money(x.cpl):'—'),h('td',{class:'num'},num(x.conv)))))))
      :h('p',{class:'mt-empty'},'Nenhuma campanha com veiculação no período.')),
    h('p',{class:'mt-fine'},'Fonte: Meta Ads · '+(acct?acct.name+' · ':'')+fmtDay(d.R.cur.startDate)+' a '+fmtDay(d.R.cur.endDate)+', comparado com '+fmtDay(d.R.prev.startDate)+' a '+fmtDay(d.R.prev.endDate)+' · CTR e CPC consideram cliques no link · atualizado às '+d.at.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}))];
}
/* ---------- LinkedIn (Community Management API, via ponte na Cloudflare) ---------- */
const LI={proxy:window.LI_PROXY||'https://remind-linkedin.polished-shape-15df.workers.dev',orgName:/remind/i};   // proxy: endereço do Worker (worker/linkedin-proxy.js)
const LIKEY='remind-li-token';
const LI_SERIES=[{id:'impressions',name:'Impressões'},{id:'followers',name:'Novos seguidores'},{id:'views',name:'Visitas à página'}];
const li={token:null,org:null,cache:{},loading:false,err:''};
try{ const t=JSON.parse(localStorage.getItem(LIKEY)||'null'); if(t&&t.exp>Date.now()+60000) li.token=t; }catch(e){}
const liOk=()=>li.token&&li.token.exp>Date.now()+30000;
// Volta do login: #metricas/li=<token>&exp=<s>  ou  #metricas/li_err=<msg>
function liFromRoute(sub){
  if(!sub||!/^li(_err)?=/.test(sub)) return false;
  const q=new URLSearchParams(sub);
  if(q.get('li')){ li.token={access:q.get('li'),exp:Date.now()+(+q.get('exp')||3600)*1000}; li.err=''; li.org=null; li.cache={}; try{ localStorage.setItem(LIKEY,JSON.stringify(li.token)); }catch(e){} }
  else li.err=q.get('li_err')||'Login não concluído.';
  pref.ch='linkedin'; savePref();
  history.replaceState(null,'','#metricas');
  return true;
}
function liConnect(){ location.href=LI.proxy+'/login?return='+encodeURIComponent(location.origin+location.pathname+'#metricas'); }
function liDisconnect(){ li.token=null; li.org=null; li.cache={}; try{ localStorage.removeItem(LIKEY); }catch(e){} render(); }
async function liApi(path,query,finder){
  const r=await fetch(LI.proxy+'/api/'+path+(query?'?'+query:''),{headers:{Authorization:'Bearer '+li.token.access,...(finder?{'X-RestLi-Method':'FINDER'}:{})}});
  const j=await r.json().catch(()=>({}));
  if(r.status===401){ li.token=null; try{ localStorage.removeItem(LIKEY); }catch(e){} throw new Error('expirou'); }
  if(!r.ok){ const e=new Error(j.message||('HTTP '+r.status)); e.status=r.status; throw e; }
  return j;
}
const urnQ=u=>encodeURIComponent(u);
const tiDay=(a,b)=>'timeIntervals=(timeRange:(start:'+a+',end:'+b+'),timeGranularityType:DAY)';
const msOf=s=>new Date(s+'T00:00').getTime();
async function liLoad(){
  if(!liOk()||!LI.proxy){ render(); return; }
  const key=pref.liPeriod;
  li.loading=true; li.err=''; render();
  try{
    if(!li.org){
      const acl=await liApi('organizationAcls','q=roleAssignee&role=ADMINISTRATOR&state=APPROVED',true);
      const ids=(acl.elements||[]).map(x=>String(x.organization||'').split(':').pop()).filter(Boolean);
      if(!ids.length) throw new Error('sem-org');
      const orgs=await Promise.all(ids.map(id=>liApi('organizations/'+id).catch(()=>null)));
      const list=orgs.filter(Boolean);
      const pick=list.find(o=>LI.orgName.test(o.localizedName||''))||list[0];
      li.org={id:String(pick.id),urn:'urn:li:organization:'+pick.id,name:pick.localizedName,vanity:pick.vanityName};
    }
    const o=li.org, R=ranges(key);
    const a=msOf(R.cur.startDate), b=msOf(ymd(addDays(new Date(R.cur.endDate+'T00:00'),1))), pa=msOf(R.prev.startDate);
    const ent='organizationalEntity='+urnQ(o.urn);
    const settle=p=>p.then(v=>v,()=>null);
    const [net,shDay,shPrev,flDay,flPrev,pgDay,pgPrev,posts]=await Promise.all([
      settle(liApi('networkSizes/'+urnQ(o.urn),'edgeType=COMPANY_FOLLOWED_BY_MEMBER')),
      settle(liApi('organizationalEntityShareStatistics','q=organizationalEntity&'+ent+'&'+tiDay(a,b))),
      settle(liApi('organizationalEntityShareStatistics','q=organizationalEntity&'+ent+'&'+tiDay(pa,a))),
      settle(liApi('organizationalEntityFollowerStatistics','q=organizationalEntity&'+ent+'&'+tiDay(a,b))),
      settle(liApi('organizationalEntityFollowerStatistics','q=organizationalEntity&'+ent+'&'+tiDay(pa,a))),
      settle(liApi('organizationPageStatistics','q=organization&organization='+urnQ(o.urn)+'&'+tiDay(a,b))),
      settle(liApi('organizationPageStatistics','q=organization&organization='+urnQ(o.urn)+'&'+tiDay(pa,a))),
      settle(liApi('posts','q=author&author='+urnQ(o.urn)+'&count=30&sortBy=CREATED',true))
    ]);
    if(!shDay&&!flDay&&!net) throw new Error('sem-acesso');
    const sum=(els,f)=>(els&&els.elements||[]).reduce((s,x)=>s+(+f(x)||0),0);
    // A API só dá totais do período somando os dias (granularidade ALL não é aceita).
    const st=x=>{ const o={}; (x&&x.elements||[]).forEach(e=>{ const t=e.totalShareStatistics||{}; for(const k in t) o[k]=(o[k]||0)+(+t[k]||0); }); o.engagement=o.impressionCount?((o.clickCount||0)+(o.likeCount||0)+(o.commentCount||0)+(o.shareCount||0))/o.impressionCount:0; return o; };
    const gain=x=>(x.followerGains?(+x.followerGains.organicFollowerGain||0)+(+x.followerGains.paidFollowerGain||0):0);
    const pv=x=>x.totalPageStatistics&&x.totalPageStatistics.views&&x.totalPageStatistics.views.allPageViews?x.totalPageStatistics.views.allPageViews.pageViews:0;
    const byDay={}, put=(t,k,v)=>{ const d=ymd(new Date(t)); (byDay[d]=byDay[d]||[0,0,0])[k]+=+v||0; };
    (shDay&&shDay.elements||[]).forEach(x=>put(x.timeRange.start,0,x.totalShareStatistics&&x.totalShareStatistics.impressionCount));
    (flDay&&flDay.elements||[]).forEach(x=>put(x.timeRange.start,1,gain(x)));
    (pgDay&&pgDay.elements||[]).forEach(x=>put(x.timeRange.start,2,pv(x)));
    const daily=[]; for(let d=new Date(R.cur.startDate+'T00:00');ymd(d)<=R.cur.endDate;d=addDays(d,1)){ const k=ymd(d); daily.push({date:k,v:byDay[k]||[0,0,0]}); }
    const c=st(shDay), p=st(shPrev);
    const tot=x=>({impressions:+x.impressionCount||0,unique:+x.uniqueImpressionsCount||0,clicks:+x.clickCount||0,likes:+x.likeCount||0,comments:+x.commentCount||0,shares:+x.shareCount||0,engagement:+x.engagement||0});
    const cur=tot(c), prev=tot(p);
    cur.followers=sum(flDay,gain); prev.followers=sum(flPrev,gain);
    cur.views=sum(pgDay,pv); prev.views=sum(pgPrev,pv);
    // Posts do período com estatísticas por post.
    let list=(posts&&posts.elements||[]).filter(x=>x.lifecycleState!=='DELETED');
    let inPeriod=list.filter(x=>(x.publishedAt||x.createdAt)>=a), recent=false;
    if(!inPeriod.length){ inPeriod=list.slice(0,6); recent=true; }
    inPeriod=inPeriod.slice(0,20);
    const sh=inPeriod.filter(x=>/^urn:li:share:/.test(x.id)).map(x=>x.id), ug=inPeriod.filter(x=>/^urn:li:ugcPost:/.test(x.id)).map(x=>x.id);
    const qs=[]; if(sh.length) qs.push('shares=List('+sh.map(urnQ).join(',')+')'); if(ug.length) qs.push('ugcPosts=List('+ug.map(urnQ).join(',')+')');
    const pst=qs.length?await settle(liApi('organizationalEntityShareStatistics','q=organizationalEntity&'+ent+'&'+qs.join('&'))):null;
    const per={}; (pst&&pst.elements||[]).forEach(x=>{ per[x.share||x.ugcPost]=x.totalShareStatistics||{}; });
    const postRows=inPeriod.map(x=>{ const s=per[x.id]||{}; return {id:x.id,text:(x.commentary||'').replace(/\{hashtag\|\\?#\|([^}]+)\}/g,'#$1').replace(/@\[([^\]]+)\]\([^)]*\)/g,'@$1'),at:x.publishedAt||x.createdAt,impressions:+s.impressionCount||0,clicks:+s.clickCount||0,likes:+s.likeCount||0,comments:+s.commentCount||0,shares:+s.shareCount||0,engagement:+s.engagement||0}; })
      .sort((m,n)=>n.impressions-m.impressions);
    li.cache[key]={at:new Date(),R,cur,prev,daily,followers:net&&net.firstDegreeSize,posts:postRows,recent};
  }catch(e){
    li.err=e.message==='expirou'?'':e.message==='sem-org'
      ?'Este perfil do LinkedIn não aparece como administrador de nenhuma Página. Entre com um perfil que administre a Página REMIND®.'
      :(e.message==='sem-acesso'||e.status===403)?'O LinkedIn ainda não liberou o acesso às estatísticas da Página. Isso depende da aprovação da Community Management API no app REMIND Gestão.'
      :'Não foi possível carregar os dados do LinkedIn ('+e.message+').';
  }
  li.loading=false;
  if(pref.liPeriod===key) render();
}
function liConnectCard(){
  return h('section',{class:'mt-connect'},
    h('div',{class:'mt-connect-ico li',html:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="3"/><path d="M8 10v7M8 7v.01M12 17v-4a2 2 0 0 1 4 0v4M12 10v7"/></svg>'}),
    h('h2',null,'Conectar o LinkedIn'),
    LI.proxy
      ?h('p',null,'Entre com o perfil do LinkedIn que administra a Página REMIND® e autorize o app "REMIND Gestão". O acesso vale por 60 dias.')
      :h('p',null,'A conexão com o LinkedIn está sendo configurada: falta a aprovação do LinkedIn para a API de Páginas.'),
    li.err?h('p',{class:'mt-err'},li.err):null,
    LI.proxy?h('button',{type:'button',class:'btn btn-primary',onclick:liConnect},li.token?'Reconectar':'Conectar LinkedIn'):null);
}
function liView(){
  if(!liOk()||!LI.proxy) return [liConnectCard()];
  const d=li.cache[pref.liPeriod], o=li.org||{};
  const bar=h('div',{class:'mt-bar-top'},
    o.name?h('a',{class:'mt-acct-name',href:'https://www.linkedin.com/company/'+(o.vanity||o.id)+'/',target:'_blank',rel:'noopener noreferrer'},o.name):null,
    tabs(PERIODS,pref.liPeriod,id=>{ pref.liPeriod=id; savePref(); if(!li.cache[id]) liLoad(); else render(); },'Período'),
    h('span',{class:'spacer'}),
    h('button',{type:'button',class:'btn btn-sm',disabled:li.loading,onclick:()=>{ delete li.cache[pref.liPeriod]; liLoad(); }},li.loading?'Atualizando…':'Atualizar'),
    h('button',{type:'button',class:'btn btn-sm btn-ghost',onclick:liDisconnect},'Desconectar'));
  if(li.err) return [bar,h('p',{class:'mt-err'},li.err)];
  if(!d) return [bar,h('p',{class:'mt-empty big'},'Carregando dados do LinkedIn…')];
  const c=d.cur, p=d.prev, idx=Math.max(0,LI_SERIES.findIndex(s=>s.id===pref.liSeries));
  const chart=lineChart(d.daily,idx,LI_SERIES[idx].name,LI_SERIES);
  requestAnimationFrame(()=>chart._draw());
  const rate=v=>(v*100).toLocaleString('pt-BR',{minimumFractionDigits:1,maximumFractionDigits:1})+'%';
  return [bar,
    h('div',{class:'mt-kpis'},
      h('div',{class:'mt-kpi'},h('div',{class:'tile-label'},'Seguidores'),h('div',{class:'mt-kpi-val'},d.followers!=null?num(d.followers):'—'),
        h('span',{class:'mt-delta '+(c.followers>0?'up':'flat')},c.followers>0?'▲ +'+num(c.followers)+' no período':'sem novos no período')),
      kpi('Impressões',c.impressions,p.impressions,num,'Vezes que os posts da Página apareceram'),
      kpi('Cliques',c.clicks,p.clicks,num,'Cliques nos posts, no nome ou no logo'),
      kpi('Reações',c.likes,p.likes,num),
      kpi('Comentários',c.comments,p.comments,num),
      kpi('Compartilhamentos',c.shares,p.shares,num),
      kpi('Taxa de engajamento',c.engagement,p.engagement,rate,'(cliques + reações + comentários + compartilhamentos) ÷ impressões')),
    h('section',{class:'mt-panel wide'},
      h('div',{class:'mt-panel-head'},h('h3',{class:'mt-panel-title'},LI_SERIES[idx].name+' por dia'),
        tabs(LI_SERIES,LI_SERIES[idx].id,id=>{ pref.liSeries=id; savePref(); render(); },'Métrica do gráfico')),
      chart),
    h('section',{class:'mt-panel wide'},
      h('h3',{class:'mt-panel-title'},d.recent?'Posts mais recentes (nenhum post no período)':'Posts do período · por impressões'),
      d.posts.length?h('div',{class:'mt-table-wrap'},h('table',{class:'mt-table'},
        h('thead',null,h('tr',null,['Post','Data','Impressões','Cliques','Reações','Coment.','Compart.','Engajamento'].map((t,i)=>h('th',{class:i>1?'num':''},t)))),
        h('tbody',null,d.posts.map(x=>h('tr',null,
          h('td',{class:'mt-camp'},h('a',{href:'https://www.linkedin.com/feed/update/'+x.id+'/',target:'_blank',rel:'noopener noreferrer'},(x.text.split('\n')[0]||'Sem texto').slice(0,120))),
          h('td',null,new Date(x.at).toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit'})),
          h('td',{class:'num'},num(x.impressions)),h('td',{class:'num'},num(x.clicks)),h('td',{class:'num'},num(x.likes)),
          h('td',{class:'num'},num(x.comments)),h('td',{class:'num'},num(x.shares)),h('td',{class:'num'},rate(x.engagement)))))))
      :h('p',{class:'mt-empty'},'Nenhum post encontrado.')),
    h('p',{class:'mt-fine'},'Fonte: LinkedIn · '+(o.name||'')+' · '+fmtDay(d.R.cur.startDate)+' a '+fmtDay(d.R.cur.endDate)+', comparado com '+fmtDay(d.R.prev.startDate)+' a '+fmtDay(d.R.prev.endDate)+' · o LinkedIn atualiza as estatísticas com até 2 dias de atraso · atualizado às '+d.at.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}))];
}
const SOON={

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
  if(t) t.replaceChildren(...tabs(CHANNELS,pref.ch,id=>{ pref.ch=id; savePref(); render(); autoLoad(); },'Canal').childNodes);
  note((pref.ch==='site'&&tokenOk()&&loading)||(pref.ch==='lp'&&tokenOk()&&lp.loading)||(pref.ch==='instagram'&&igOk()&&ig.loading)||(pref.ch==='ads'&&igOk()&&ad.loading)||(pref.ch==='linkedin'&&liOk()&&li.loading)?'Carregando…':'');
  r.replaceChildren(...(pref.ch==='site'?siteView():pref.ch==='lp'?lpView():pref.ch==='instagram'?igView():pref.ch==='ads'?adView():pref.ch==='linkedin'?liView():soonView(pref.ch)).filter(Boolean));
}

A.onLeave.push(()=>{ active=false; });
function onRoute(v,sub){
  if(v!=='metricas'){ active=false; return; }
  liFromRoute(sub)||gaFromRoute(sub);
  active=true; render(); autoLoad();
}
function autoLoad(){
  if(pref.ch==='site'&&tokenOk()&&!cache[pref.period]&&!loading) load();
  if(pref.ch==='lp'&&tokenOk()&&!lp.cache[pref.lpPeriod]&&!lp.loading) lpLoad();
  if(pref.ch==='instagram'&&igOk()&&!ig.cache[pref.igPeriod]&&!ig.loading) igLoad();
  if(pref.ch==='ads'&&igOk()&&!ad.cache[pref.adAcct+'|'+pref.adPeriod]&&!ad.loading) adLoad();
  if(pref.ch==='linkedin'&&liOk()&&LI.proxy&&!li.cache[pref.liPeriod]&&!li.loading) liLoad();
}
// Peças usadas pelo painel de métricas dos projetos especiais (especial.js).
window.MT_API={gaOk:tokenOk,gaRun:(prop,req)=>batch(req,false,prop),igOk,igConnect,loadFb,graph,igInsights,
  lineChart,kpi,barList,tabs,ranges,rows,top,num,pct,dur,ymd,addDays,fmtDay,CHANNEL_PT,DEVICE_PT,SRC_PT};
A.onRoute.push(onRoute);
igLong();   // acesso da Meta salvo antes da mudança: troca pelo de 60 dias
if(A.route) onRoute(A.route.view,A.route.sub);   // sistema aberto direto em #metricas
})();
