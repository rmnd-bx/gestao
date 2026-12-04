/* Módulo Financeiro: Visão geral, Receitas (entradas/saídas por mês, cartões) e Clientes. */
(function(){
const A=window.APP; if(!A) return;
const {h,ymd,todayStr,fmtDate,toast,ICON,newId}=A;
const MONTHS=['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
const MON3=['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'];
const METHODS={pix:'Pix',boleto:'Boleto',cartao:'Cartão de crédito'};
const KINDS={mensal:'Mensal (recorrente)',anual:'Anual (recorrente)',parcelada:'Parcelada',unica:'Única'};
const COLS={receitas:'fin_receitas',despesas:'fin_despesas',cartoes:'fin_cartoes',clientes:'clientes'};
const LKEY='remind-financeiro';

let fdb=null, loaded=false;
const S={receitas:{},despesas:{},cartoes:{},clientes:{}};
let cfg={taxRate:0,balanceBase:0,balanceAt:''};
let tab='geral';
let curYM=todayStr().slice(0,7);
let evoOff=0, projOff=0;   // deslocamento (meses) das janelas dos gráficos da Visão geral
let M=null;            // modal aberto: {type,id,draft,ym}
let writing=Promise.resolve();

/* ---------- utilidades ---------- */
const r2=v=>Math.round((+v||0)*100)/100;
// Ocultar valores: por padrão oculto; a escolha fica guardada neste navegador.
// Nas telas os números viram "•••"; nos formulários (modais), nas mensagens e nas tarefas o valor real é usado.
let hideNums=true; try{ hideNums=localStorage.getItem('remind-fin-hide')!=='0'; }catch(e){}
let inModal=false;
const masked=()=>hideNums&&!inModal;
const MASK='•••••';
const brlRaw=v=>r2(v).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const brl=v=>masked()?'R$ '+MASK:brlRaw(v);
const brl0=v=>masked()?'R$ '+MASK:Math.round(+v||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL',maximumFractionDigits:0});
const pct=v=>!isFinite(v)?'—':masked()?'••%':(v*100).toFixed(1).replace('.',',')+'%';
const num=(v,d)=>masked()?'•,••':v.toFixed(d).replace('.',',');
const short=v=>{ if(masked()) return '•••'; const a=Math.abs(v); return (v<0?'-':'')+(a>=1e6?(a/1e6).toFixed(1).replace('.',',')+'mi':a>=1e3?Math.round(a/1e3)+'k':Math.round(a)); };
const EYE='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
const EYE_OFF='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.6 5.1A10.6 10.6 0 0 1 12 5c6.4 0 10 7 10 7a17.6 17.6 0 0 1-2.5 3.4M6.6 6.6C3.8 8.4 2 12 2 12s3.6 7 10 7c1.8 0 3.4-.5 4.8-1.3"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/><path d="M3 3l18 18"/></svg>';
function toggleNums(){ hideNums=!hideNums; try{ localStorage.setItem('remind-fin-hide',hideNums?'1':'0'); }catch(e){} render(); }
const pad=n=>String(n).padStart(2,'0');
const ymOf=s=>s?s.slice(0,7):'';
function ymAdd(ym,n){ const [y,m]=ym.split('-').map(Number); const d=new Date(y,m-1+n,1); return d.getFullYear()+'-'+pad(d.getMonth()+1); }
function monthsBetween(a,b){ const [y1,m1]=a.split('-').map(Number),[y2,m2]=b.split('-').map(Number); return (y2-y1)*12+(m2-m1); }
function addMonths(s,n){ const [y,m,d]=s.split('-').map(Number); const last=new Date(y,m+n,0).getDate(); return ymd(new Date(y,m-1+n,Math.min(d,last))); }
const ymLabel=ym=>MONTHS[+ym.slice(5,7)-1]+' '+ym.slice(0,4);
const nowIso=()=>new Date().toISOString();
const esc=s=>String(s==null?'':s);

/* ---------- gravação ---------- */
function saveLocal(){ try{ localStorage.setItem(LKEY,JSON.stringify({...S,cfg})); }catch(e){} }
function put(kind,id,data){
  S[kind][id]=data; render();
  if(!fdb){ saveLocal(); return; }
  writing=writing.then(()=>fdb.collection(COLS[kind]).doc(id).set(data)).catch(()=>toast('Não foi possível salvar. Tente de novo.'));
}
function del(kind,id){
  delete S[kind][id]; render();
  if(!fdb){ saveLocal(); return; }
  writing=writing.then(()=>fdb.collection(COLS[kind]).doc(id).delete()).catch(()=>toast('Não foi possível excluir.'));
}
function putCfg(next){
  cfg={...cfg,...next}; render();
  if(!fdb){ saveLocal(); return; }
  writing=writing.then(()=>fdb.doc('meta/financeiro').set(cfg)).catch(()=>toast('Não foi possível salvar. Tente de novo.'));
}

/* ---------- regras de cálculo ---------- */
// Receita: {name, clientId, total, n, first, received:{k:iso}}
function recInst(r,k){
  const n=Math.max(1,parseInt(r.n)||1), total=+r.total||0;
  const base=Math.floor(total*100/n)/100;
  const val=k===n-1?r2(total-base*(n-1)):base;
  const date=addMonths(r.first,k);
  const got=r.received&&r.received[k];
  return {k,n,val,date,got,status:got?'recebido':date<todayStr()?'atrasado':'aberto'};
}
function recOcc(r,ym){
  if(!r.first) return null;
  const k=monthsBetween(ymOf(r.first),ym), n=Math.max(1,parseInt(r.n)||1);
  return k<0||k>=n?null:recInst(r,k);
}
// Despesa: {name, amount, kind, n, first, end, method, cardId, paid:{k:iso}}
// kind 'anual': cobra o valor uma vez por ano, na data do 1º vencimento (k = nº do ano).
const recur=d=>d.kind==='mensal'||d.kind==='anual';
function desTotalN(d){ return recur(d)?Infinity:d.kind==='parcelada'?Math.max(1,parseInt(d.n)||1):1; }
// Recorrentes têm valor variável: vals={k:valor} guarda cada mudança a partir da ocorrência k.
// Vale o último valor com chave <= k; meses anteriores à mudança mantêm o valor antigo.
function desVal(d,k){
  if(!recur(d)||!d.vals) return +d.amount||0;
  const ks=Object.keys(d.vals).map(Number).sort((a,b)=>a-b);
  let v=d.vals[ks[0]];
  for(const x of ks){ if(x<=k) v=d.vals[x]; else break; }
  return +v||0;
}
// Índice da ocorrência a partir do mês ym (anual: a próxima cobrança anual).
function desKFrom(d,ym){
  const k=monthsBetween(ymOf(d.first),ym);
  return Math.max(0,d.kind==='anual'?Math.ceil(k/12):k);
}
function desInst(d,k){
  const date=addMonths(d.first,d.kind==='anual'?k*12:k);
  const got=d.paid&&d.paid[k];
  return {k,val:desVal(d,k),date,got,status:got?'pago':date<todayStr()?'atrasado':'aberto'};
}
function desOcc(d,ym){
  if(!d.first) return null;
  let k=monthsBetween(ymOf(d.first),ym);
  if(d.kind==='anual'){ if(k%12) return null; k=k/12; }
  if(k<0||k>=desTotalN(d)) return null;
  if(recur(d)&&d.end&&ym>ymOf(d.end)) return null;
  return desInst(d,k);
}
function desYear(d,year){ let s=0; for(let m=1;m<=12;m++){ const o=desOcc(d,year+'-'+pad(m)); if(o) s+=o.val; } return s; }
function paidCount(d){ return d.paid?Object.keys(d.paid).length:0; }
// Fatura do cartão no mês: soma dos itens do cartão com ocorrência naquele mês.
function invoice(cid,ym){
  const c=S.cartoes[cid]; if(!c) return null;
  const items=[];
  for(const [id,d] of Object.entries(S.despesas)){
    if(d.method!=='cartao'||d.cardId!==cid) continue;
    const o=desOcc(d,ym); if(o) items.push([id,d,o]);
  }
  const total=r2(items.reduce((s,x)=>s+x[2].val,0));
  const last=new Date(+ym.slice(0,4),+ym.slice(5,7),0).getDate();
  const due=ym+'-'+pad(Math.min(Math.max(1,parseInt(c.dueDay)||10),last));
  const got=c.paid&&c.paid[ym];
  return {cid,c,items,total,due,got,status:got?'pago':due<todayStr()?'atrasado':'aberto'};
}
function monthTotals(ym){
  let ent=0,entGot=0,sai=0,saiGot=0,impDes=0;
  for(const r of Object.values(S.receitas)){ const o=recOcc(r,ym); if(o){ ent+=o.val; if(o.got) entGot+=o.val; } }
  for(const d of Object.values(S.despesas)){
    const o=desOcc(d,ym); if(!o) continue;
    if(isTax(d)) impDes+=o.val;                      // DAS, DARF etc. lançados como despesa
    if(d.method==='cartao') continue;
    sai+=o.val; if(o.got) saiGot+=o.val;
  }
  for(const cid of Object.keys(S.cartoes)){ const inv=invoice(cid,ym); if(inv&&inv.total){ sai+=inv.total; if(inv.got) saiGot+=inv.total; } }
  const impRate=ent*(+cfg.taxRate||0)/100;          // estimativa por alíquota (opcional, padrão 0%)
  const res=ent-sai-impRate;
  // imp = total de impostos para exibir; impDes já está dentro das saídas.
  return {ent:r2(ent),entGot:r2(entGot),sai:r2(sai),saiGot:r2(saiGot),imp:r2(impRate+impDes),impRate:r2(impRate),res:r2(res),margem:ent?res/ent:NaN};
}
function yearTotals(year){
  const t={ent:0,sai:0,imp:0,impRate:0,res:0,entGot:0,saiGot:0};
  for(let m=1;m<=12;m++){ const x=monthTotals(year+'-'+pad(m)); for(const k in t) t[k]+=x[k]; }
  t.margem=t.ent?t.res/t.ent:NaN; return t;
}
// Saldo = saldo informado + tudo que entrou/saiu (marcado como recebido/pago) depois do ajuste.
function balance(){
  const since=cfg.balanceAt||'';
  let s=+cfg.balanceBase||0;
  for(const r of Object.values(S.receitas)) for(const k in (r.received||{})) if(r.received[k]>=since) s+=recInst(r,+k).val;
  for(const d of Object.values(S.despesas)){ if(d.method==='cartao') continue; for(const k in (d.paid||{})) if(d.paid[k]>=since) s-=desInst(d,+k).val; }
  for(const [cid,c] of Object.entries(S.cartoes)) for(const ym in (c.paid||{})) if(c.paid[ym]>=since){ const inv=invoice(cid,ym); if(inv) s-=inv.total; }
  return r2(s);
}
function lateCount(){
  const today=todayStr(); let n=0;
  for(const r of Object.values(S.receitas)){ const nn=Math.max(1,parseInt(r.n)||1); for(let k=0;k<nn;k++){ const o=recInst(r,k); if(o.status==='atrasado') n++; if(o.date>today) break; } }
  return n;
}

/* ---------- render geral ---------- */
function render(){
  if(!loaded) return;
  const late=lateCount();
  const nc=document.getElementById('nav-count-fin'); if(nc) nc.textContent=late||'';
  document.querySelectorAll('#fin-tabs button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.t===tab?'true':'false'));
  const act=document.getElementById('fin-actions');
  const root=document.getElementById('fin-root');
  const B=(label,cls,fn,icon)=>h('button',{type:'button',class:'btn '+(cls||''),onclick:fn},icon?h('span',{html:ICON.plus,'aria-hidden':'true',style:'display:flex'}):null,label);
  const eye=h('button',{type:'button',class:'icon-btn eye-btn','aria-pressed':hideNums?'false':'true',
    'aria-label':hideNums?'Mostrar valores':'Ocultar valores',title:hideNums?'Mostrar valores':'Ocultar valores',
    html:hideNums?EYE_OFF:EYE,onclick:toggleNums});
  if(tab==='geral'){ act.replaceChildren(eye); root.replaceChildren(viewGeral()); }
  else{
    act.replaceChildren(eye,B('Novo cartão','',()=>openM('cartao','new')),B('Despesa','',()=>openM('despesa','new'),1),B('Receita','btn-primary',()=>openM('receita','new'),1));
    root.replaceChildren(viewReceitas());
  }
  // Módulo CADASTRO (clientes): mesma base de dados, tela própria no menu.
  const cAct=document.getElementById('cad-actions'), cRoot=document.getElementById('cad-root');
  if(cAct&&cRoot){
    const kc=cRoot.scrollTop;
    cAct.replaceChildren(B('Copiar link de cadastro','',()=>copyLink('n'+newId().slice(1))),B('Cadastrar cliente','btn-primary',()=>openM('cliente','new'),1));
    cRoot.replaceChildren(viewClientes()); cRoot.scrollTop=kc;
  }
  if(M) renderM();
  setTimeout(runAutoTasks,0);   // dados novos podem cair na janela de 3 dias
}

function tile(label,big,side,opts){
  opts=opts||{};
  return h('div',{class:'tile'+(opts.accent?' accent':'')+(opts.small?' small':'')},
    h('div',{class:'tile-head'},h('span',{class:'tile-label'},label),opts.btn||null),
    opts.extra||null,
    h('div',{class:'tile-foot'},h('span',{class:'tile-big'+(opts.neg&&!masked()?' neg':'')},big),side?h('span',{class:'tile-side'},side):null),
    opts.bar!=null?h('div',{class:'tile-bar'},h('span',{style:'width:'+Math.max(0,Math.min(100,opts.bar))+'%'})):null);
}

function viewGeral(){
  const ym=todayStr().slice(0,7), year=ym.slice(0,4);
  const mt=monthTotals(ym), yt=yearTotals(year);
  const bal=balance();
  // Saúde: quanto entra para cada R$ 1 que sai no ano (saídas + impostos), e fôlego de caixa em meses.
  const outY=yt.sai+yt.impRate;
  const ratio=outY?yt.ent/outY:(yt.ent?Infinity:NaN);
  const monthsSoFar=+ym.slice(5,7);
  let saiPast=0; for(let m=1;m<=monthsSoFar;m++) saiPast+=monthTotals(year+'-'+pad(m)).sai;
  const avgOut=saiPast/monthsSoFar;
  const runway=avgOut>0?bal/avgOut:NaN;
  const state=!isFinite(ratio)&&!yt.ent?null:ratio>=1.2?['ok','Saudável']:ratio>=1?['warn','Atenção']:['bad','Crítico'];
  const healthTile=h('div',{class:'tile health-tile'},
    h('div',{class:'tile-head'},h('span',{class:'tile-label'},'Saúde do negócio · '+year)),
    h('div',{class:'health'},ring(ratio),
      h('div',{class:'health-txt'},
        state?h('span',{class:'health-state '+state[0]},state[1]):h('span',{class:'health-state'},'Sem dados'),
        h('span',{class:'health-note'},isFinite(ratio)?'Entram '+brl(ratio)+' para cada R$ 1 que sai no ano.':'Cadastre receitas e despesas.'),
        h('span',{class:'health-note'},!isFinite(runway)?'':runway<0?'Saldo negativo: sem fôlego de caixa.':'Fôlego de caixa: '+num(runway,1)+' meses de despesas.'))));

  const balBtn=h('button',{type:'button',class:'btn-mini',onclick:()=>openM('saldo')},'Ajustar');
  const taxBtn=h('button',{type:'button',class:'btn-mini',onclick:()=>openM('config')},(cfg.taxRate||0)+'%');
  // Números do ano inteiro (previsto); os do mês ficam na aba Receitas.
  const realized=yt.entGot-yt.saiGot;
  // 3 cards em cima, 3 embaixo e a Saúde do negócio em pé, ocupando as duas linhas à direita.
  const top=h('div',{class:'fin-grid dash'},
    tile('Faturamento total do ano · '+year,brl0(yt.ent),'/ recebido '+brl0(yt.entGot),{bar:yt.ent?yt.entGot/yt.ent*100:0}),
    tile('Despesas do ano · '+year,brl0(yt.sai),'/ pago '+brl0(yt.saiGot),{bar:yt.sai?yt.saiGot/yt.sai*100:0}),
    tile('Saldo atual na conta',brl0(bal),cfg.balanceAt?'ajustado em '+fmtDate(cfg.balanceAt.slice(0,10)).slice(0,5):'informe o saldo',{btn:balBtn,neg:bal<0}),
    healthTile,
    tile('Impostos do ano · '+year,brl0(yt.imp),'DAS, DARF e outros',{btn:cfg.taxRate?taxBtn:null}),
    tile('Margem líquida do ano · '+year,pct(yt.margem),'/ receita '+brl0(yt.ent),{neg:yt.margem<0}),
    tile('Resultado líquido do ano · '+year,brl0(yt.res),'/ realizado '+brl0(realized),{neg:yt.res<0}));

  // Evolução: 12 meses terminando no mês atual. Projeção: 12 meses começando no mês atual. Setas andam 1 mês.
  const win=start=>Array.from({length:12},(_,i)=>{ const key=ymAdd(start,i), m=+key.slice(5,7);
    return {key,label:MON3[m-1]+(m===1||i===0?'/'+key.slice(2,4):''),full:MONTHS[m-1]+' '+key.slice(0,4),t:monthTotals(key)}; });
  const evoW=win(ymAdd(ym,-11+evoOff)), projW=win(ymAdd(ym,projOff));
  const evo=evoW.map(x=>({label:x.label,full:x.full,a:x.key<=ym?x.t.entGot:null,b:x.key<=ym?x.t.saiGot:null}));
  const proj=projW.map(x=>({label:x.label,full:x.full,a:x.t.ent,b:x.t.sai+x.t.impRate,future:x.key>=ym}));
  const range=w=>MON3[+w[0].key.slice(5,7)-1]+'/'+w[0].key.slice(2,4)+' – '+MON3[+w[11].key.slice(5,7)-1]+'/'+w[11].key.slice(2,4);
  const nav=(off,set,what)=>h('div',{class:'chart-nav'},
    off?h('button',{type:'button',class:'btn-mini',onclick:()=>{ set(0); render(); }},'Hoje'):null,
    h('button',{type:'button',class:'icon-btn','aria-label':what+': mês anterior',html:ICON.prev,onclick:()=>{ set(off-1); render(); }}),
    h('button',{type:'button',class:'icon-btn','aria-label':what+': próximo mês',html:ICON.next,onclick:()=>{ set(off+1); render(); }}));
  const row3=h('div',{class:'fin-grid two grow'},
    h('div',{class:'tile chart-tile'},
      h('div',{class:'tile-head'},h('span',{class:'tile-label'},'Evolução financeira · '+range(evoW)),nav(evoOff,v=>{evoOff=v;},'Evolução')),
      legend([['Recebido','var(--c-rec)'],['Pago','var(--c-des)']]),
      barChart(evo,'Recebido','Pago')),
    h('div',{class:'tile chart-tile'},
      h('div',{class:'tile-head'},h('span',{class:'tile-label'},'Projeção de entradas e saídas · '+range(projW)),nav(projOff,v=>{projOff=v;},'Projeção')),
      legend([['Entradas previstas','var(--c-rec)',1],['Saídas previstas','var(--c-des)',1]]),
      lineChart(proj,'Entradas','Saídas')));
  return h('div',{class:'fill'},top,row3);
}
function legend(items){ return h('div',{class:'legend'},items.map(([l,c,line])=>h('span',null,h('i',{class:line?'line':null,style:'background:'+c}),l))); }

function ring(ratio){
  const NS='http://www.w3.org/2000/svg';
  const s=document.createElementNS(NS,'svg'); s.setAttribute('viewBox','0 0 104 104'); s.setAttribute('aria-hidden','true');
  const R=44, C=2*Math.PI*R, frac=isFinite(ratio)?Math.max(0,Math.min(1,ratio/2)):0;
  const col=!isFinite(ratio)?'var(--faint)':ratio>=1.2?'var(--ok)':ratio>=1?'var(--warn)':'var(--danger)';
  s.innerHTML='<circle cx="52" cy="52" r="'+R+'" fill="none" stroke="var(--card-2)" stroke-width="7"/>'+
    '<circle cx="52" cy="52" r="'+R+'" fill="none" stroke="'+col+'" stroke-width="7" stroke-linecap="round" stroke-dasharray="'+(C*frac)+' '+C+'" transform="rotate(-90 52 52)"/>'+
    '<text x="52" y="58" text-anchor="middle" fill="var(--fg)" style="font:700 19px var(--font)">'+(isFinite(ratio)?num(ratio,2)+'x':'—')+'</text>';
  return s;
}

/* ---------- gráficos (SVG, com dica ao passar o mouse) ---------- */
const W=600,PL=44,PR=8,PT=10,PB=24;
let H=230;
function niceMax(v){ if(v<=0) return 1000; const p=Math.pow(10,Math.floor(Math.log10(v))); const n=v/p; return (n<=1?1:n<=2?2:n<=5?5:10)*p; }
// O gráfico ocupa toda a altura livre do card: redesenha quando o tamanho muda.
function chartFrame(data,draw,la,lb){
  const wrap=h('div',{class:'chart'});
  const tip=h('div',{class:'tip',hidden:true});
  let lastH=0;
  const paint=()=>{
    const w=wrap.clientWidth, hh=wrap.clientHeight;
    if(!w||!hh) return;
    const vh=Math.max(160,Math.round(hh*W/w));
    if(vh===lastH) return; lastH=vh; H=vh;
    paintSvg(wrap,tip,data,draw,la,lb);
  };
  if(window.ResizeObserver) new ResizeObserver(paint).observe(wrap);
  H=230; paintSvg(wrap,tip,data,draw,la,lb);
  return wrap;
}
function paintSvg(wrap,tip,data,draw,la,lb){
  const max=niceMax(Math.max(0,...data.flatMap(d=>[d.a||0,d.b||0])));
  const pw=W-PL-PR, ph=H-PT-PB, gw=pw/data.length;
  const y=v=>PT+ph-(v/max)*ph;
  let svg='';
  for(let i=0;i<=4;i++){ const v=max*i/4, yy=y(v); svg+='<line class="grid" x1="'+PL+'" x2="'+(W-PR)+'" y1="'+yy+'" y2="'+yy+'"/><text class="ax" x="'+(PL-8)+'" y="'+(yy+3)+'" text-anchor="end">'+short(v)+'</text>'; }
  data.forEach((d,i)=>{ svg+='<text class="ax" x="'+(PL+gw*i+gw/2)+'" y="'+(H-6)+'" text-anchor="middle">'+d.label+'</text>'; });
  svg+=draw({y,gw,ph,max});
  data.forEach((d,i)=>{ svg+='<rect class="hit" data-i="'+i+'" x="'+(PL+gw*i)+'" y="'+PT+'" width="'+gw+'" height="'+ph+'"/>'; });
  wrap.innerHTML='<svg viewBox="0 0 '+W+' '+H+'" role="img" aria-label="'+la+' e '+lb+' por mês">'+svg+'</svg>';
  tip.hidden=true; wrap.append(tip);
  wrap.querySelectorAll('.hit').forEach(r=>{
    r.addEventListener('mouseenter',()=>{
      const d=data[+r.dataset.i];
      tip.replaceChildren(h('strong',null,d.full),
        h('div',null,h('span',{class:'k',style:'background:var(--c-rec)'}),la,h('span',{class:'v'},d.a==null?'—':brl(d.a))),
        h('div',null,h('span',{class:'k',style:'background:var(--c-des)'}),lb,h('span',{class:'v'},d.b==null?'—':brl(d.b))),
        d.a!=null?h('div',null,'Saldo',h('span',{class:'v'},brl((d.a||0)-(d.b||0)))):null);
      tip.hidden=false;
      const box=wrap.getBoundingClientRect(), rb=r.getBoundingClientRect();
      let left=rb.left-box.left+rb.width/2+12; if(left+tip.offsetWidth>box.width) left=rb.left-box.left+rb.width/2-tip.offsetWidth-12;
      tip.style.left=Math.max(0,left)+'px'; tip.style.top='8px';
    });
    r.addEventListener('mouseleave',()=>{ tip.hidden=true; });
  });
}
function barChart(data,la,lb){
  return chartFrame(data,({y,gw})=>{
    const bw=Math.min(14,gw*0.3); let s='';
    const bar=(x,v,c)=>{ if(v==null||v<=0) return ''; const top=y(v), bot=y(0), r=Math.min(4,(bot-top)/2);
      return '<path fill="'+c+'" d="M'+x+','+bot+'V'+(top+r)+'Q'+x+','+top+' '+(x+r)+','+top+'H'+(x+bw-r)+'Q'+(x+bw)+','+top+' '+(x+bw)+','+(top+r)+'V'+bot+'Z"/>'; };
    data.forEach((d,i)=>{ const cx=PL+gw*i+gw/2; s+=bar(cx-bw-1,d.a,'var(--c-rec)')+bar(cx+1,d.b,'var(--c-des)'); });
    return s;
  },la,lb);
}
function lineChart(data,la,lb){
  return chartFrame(data,({y,gw})=>{
    let s='';
    const pts=k=>data.map((d,i)=>[PL+gw*i+gw/2,y(d[k]||0)]);
    const first=data.findIndex(d=>d.future);
    for(const [k,c] of [['a','var(--c-rec)'],['b','var(--c-des)']]){
      const p=pts(k);
      const solid=first<0?p:p.slice(0,first+1), dash=first<0?[]:p.slice(first);
      if(solid.length>1) s+='<polyline fill="none" stroke="'+c+'" stroke-width="2" stroke-linejoin="round" points="'+solid.join(' ')+'"/>';
      if(dash.length>1) s+='<polyline fill="none" stroke="'+c+'" stroke-width="2" stroke-dasharray="5 4" stroke-linejoin="round" points="'+dash.join(' ')+'"/>';
      p.forEach(([x,yy])=>{ s+='<circle cx="'+x+'" cy="'+yy+'" r="4" fill="'+c+'" stroke="var(--panel)" stroke-width="2"/>'; });
    }
    return s;
  },la,lb);
}

/* ---------- aba Receitas ---------- */
function monthBar(){
  return h('div',{class:'cal-bar'},
    h('strong',null,ymLabel(curYM)),
    h('button',{type:'button',class:'icon-btn','aria-label':'Mês anterior',html:ICON.prev,onclick:()=>{curYM=ymAdd(curYM,-1);render();}}),
    h('button',{type:'button',class:'btn-mini',onclick:()=>{curYM=todayStr().slice(0,7);render();}},'Hoje'),
    h('button',{type:'button',class:'icon-btn','aria-label':'Próximo mês',html:ICON.next,onclick:()=>{curYM=ymAdd(curYM,1);render();}}));
}
function rowEl(cls,cells,onopen){
  const tr=h('tr',{class:cls||null,tabindex:'0',onclick:onopen,onkeydown:e=>{ if(e.key==='Enter') onopen(); }},cells.map(c=>h('td',null,c)));
  return tr;
}
const stop=fn=>e=>{ e.stopPropagation(); fn(); };
const openCards=new Set();   // faturas de cartão expandidas na tabela de Saídas (começam fechadas)
const PEN='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/></svg>';
const stTag=s=>h('span',{class:'st '+s},{aberto:'Em aberto',atrasado:'Atrasado',recebido:'Recebido',pago:'Pago'}[s]);
function okBtn(label,fn){ return h('button',{type:'button',class:'btn-ok',title:label,'aria-label':label,html:ICON.check,onclick:stop(fn)}); }

function viewReceitas(){
  const t=monthTotals(curYM);
  const tiles=h('div',{class:'fin-grid five'},
    tile('Entradas',brl0(t.ent),'/ recebido '+brl0(t.entGot),{small:true}),
    tile('Saídas',brl0(t.sai),'/ pago '+brl0(t.saiGot),{small:true}),
    tile('Receita líquida',brl0(t.res),null,{small:true,neg:t.res<0}),
    tile('Impostos',brl0(t.imp),'DAS, DARF…',{small:true}),
    tile('Margem líquida',pct(t.margem),null,{small:true,neg:t.margem<0}));

  // Entradas
  const ents=[];
  for(const [id,r] of Object.entries(S.receitas)){ const o=recOcc(r,curYM); if(o) ents.push([id,r,o]); }
  ents.sort((a,b)=>a[2].date<b[2].date?-1:1);
  const entBody=h('tbody',null,ents.length?ents.map(([id,r,o])=>{
    const cl=S.clientes[r.clientId];
    return rowEl(null,[
      h('span',{class:'name'},r.name||'Sem nome'),
      cl?(cl.nome||cl.razao||'—'):'—',
      h('span',{class:'num'},brl(r.total)),
      o.k+1+'/'+o.n,
      h('span',{class:'num'},brl(o.val)),
      fmtDate(o.date),
      stTag(o.status),
      h('span',{class:'row-act'},
        o.status==='atrasado'?h('button',{type:'button',class:'btn-wa',onclick:stop(()=>cobrar(r,o))},'Cobrar'):null,
        o.status!=='recebido'?okBtn('Marcar como recebido',()=>toggleRec(id,o.k)):null)
    ],()=>openM('receita',id));
  }):h('tr',{class:'empty'},h('td',{colspan:'8'},'Nenhuma entrada neste mês.')));
  const entSec=h('section',{class:'fin-sec out'},
    h('div',{class:'fin-sec-head'},h('span',{class:'dot',style:'background:var(--c-rec)'}),h('h2',null,'Entradas'),h('span',{class:'sum'},brl(t.ent))),
    h('div',{class:'tbl-wrap'},h('table',{class:'tbl'},
      h('thead',null,h('tr',null,['Projeto','Cliente','Valor total','Parcela','Valor mensal','Recebimento','Status',''].map(x=>h('th',null,x)))),entBody)));

  // Saídas (despesas normais + uma linha por cartão com os itens embaixo)
  const groups=[];
  for(const [id,d] of Object.entries(S.despesas)){ if(d.method==='cartao') continue; const o=desOcc(d,curYM); if(o) groups.push({date:o.date,rows:[desRow(id,d,o)]}); }
  for(const cid of Object.keys(S.cartoes)){
    const inv=invoice(cid,curYM); if(!inv||!inv.items.length) continue;
    const c=inv.c;
    const open=openCards.has(cid);
    const tog=()=>{ if(openCards.has(cid)) openCards.delete(cid); else openCards.add(cid); render(); };
    const rows=[rowEl('card-row'+(open?' open':''),[
      h('span',{class:'card-name'},h('span',{class:'chev','aria-hidden':'true'}),h('span',null,h('span',{class:'name'},'Fatura '+(c.name||'Cartão')+(c.last4?' •••• '+c.last4:'')),h('span',{class:'sub-txt'},inv.items.length+(inv.items.length===1?' item':' itens')+(c.limit?' · limite '+brl0(c.limit):'')))),
      h('span',{class:'num'},brl(inv.total)),'—','—','Cartão de crédito',fmtDate(inv.due),stTag(inv.status),
      h('span',{class:'row-act'},
        h('button',{type:'button',class:'btn-ok edit',title:'Editar cartão','aria-label':'Editar cartão',html:PEN,onclick:stop(()=>openM('cartao',cid))}),
        inv.status!=='pago'?okBtn('Marcar fatura como paga',()=>toggleInvoice(cid,curYM)):null)
    ],tog)];
    rows[0].setAttribute('aria-expanded',open?'true':'false');
    rows[0].title=open?'Recolher itens da fatura':'Ver itens da fatura';
    if(open) inv.items.sort((a,b)=>(a[1].name||'')<(b[1].name||'')?-1:1).forEach(([id,d,o])=>rows.push(desRow(id,d,o,true)));
    groups.push({date:inv.due,rows});
  }
  groups.sort((a,b)=>a.date<b.date?-1:1);
  const saiBody=h('tbody',null,groups.length?groups.flatMap(g=>g.rows):h('tr',{class:'empty'},h('td',{colspan:'8'},'Nenhuma saída neste mês.')));
  const saiSec=h('section',{class:'fin-sec out grow'},
    h('div',{class:'fin-sec-head'},h('span',{class:'dot',style:'background:var(--c-des)'}),h('h2',null,'Saídas'),h('span',{class:'sum'},brl(t.sai)),
      h('span',{class:'spacer'}),h('span',{class:'m-note'},'Itens do cartão entram só pelo total da fatura.')),
    h('div',{class:'tbl-wrap'},h('table',{class:'tbl'},
      h('thead',null,h('tr',null,['Despesa','Valor mensal','Valor anual','Parcelas','Pagamento','Vencimento','Status',''].map(x=>h('th',null,x)))),saiBody)));
  return h('div',{class:'fill'},monthBar(),tiles,h('div',{style:'height:12px'}),entSec,h('div',{style:'height:12px'}),saiSec);
}
function desRow(id,d,o,isItem){
  const parc=d.kind==='mensal'?'Mensal':d.kind==='anual'?'Anual':d.kind==='unica'?'Única':paidCountShown(d,o)+'/'+desTotalN(d);
  return rowEl(isItem?'item-row':null,[
    h('span',{class:'name'},d.name||'Sem nome'),
    h('span',{class:'num',title:d.kind==='anual'?'Valor anual dividido por 12':null},brl(d.kind==='anual'?o.val/12:o.val)),
    h('span',{class:'num'},brl(desYear(d,curYM.slice(0,4)))),
    parc,
    METHODS[d.method]||'—',
    isItem?'—':fmtDate(o.date),
    isItem?h('span',{class:'sub-txt'},'na fatura'):stTag(o.status),
    h('span',{class:'row-act'},!isItem&&o.status!=='pago'?okBtn('Marcar como pago',()=>toggleDes(id,o.k)):null)
  ],()=>openM('despesa',id));
}
// Para itens no cartão, a parcela conta como paga quando a fatura do mês foi paga.
function paidCountShown(d,o){
  if(d.method!=='cartao') return paidCount(d);
  const c=S.cartoes[d.cardId]; let n=0;
  for(let k=0;k<desTotalN(d);k++){ const ym=ymOf(addMonths(d.first,k)); if(c&&c.paid&&c.paid[ym]) n++; }
  return n;
}
function toggleRec(id,k){ const r=S.receitas[id]; const rec={...(r.received||{})}; if(rec[k]) delete rec[k]; else rec[k]=nowIso(); put('receitas',id,{...r,received:rec}); toast(rec[k]?'Marcado como recebido':'Recebimento desfeito'); }
function toggleDes(id,k){ const d=S.despesas[id]; const p={...(d.paid||{})}; if(p[k]) delete p[k]; else p[k]=nowIso(); put('despesas',id,{...d,paid:p}); toast(p[k]?'Marcado como pago':'Pagamento desfeito'); }
function toggleInvoice(cid,ym){ const c=S.cartoes[cid]; const p={...(c.paid||{})}; if(p[ym]) delete p[ym]; else p[ym]=nowIso(); put('cartoes',cid,{...c,paid:p}); toast(p[ym]?'Fatura marcada como paga':'Pagamento desfeito'); }

function phoneDigits(p){ let d=String(p||'').replace(/\D/g,''); if(d.length===10||d.length===11) d='55'+d; return d; }
function cobrar(r,o){
  const cl=S.clientes[r.clientId];
  const tel=cl&&phoneDigits(cl.telefone);
  if(!tel||tel.length<12){ toast('Cadastre o telefone do cliente no módulo Cadastro'); return; }
  const quem=(cl.responsavel||cl.nome||'').split(' ')[0];
  const msg='Olá'+(quem?' '+quem:'')+', tudo bem? Aqui é da Remind. '+
    'Passando para lembrar que a parcela '+(o.k+1)+'/'+o.n+' do projeto '+(r.name||'')+', no valor de '+brlRaw(o.val)+', venceu em '+fmtDate(o.date)+'. '+
    'Consegue verificar o pagamento pra gente? Se já tiver pago, é só nos enviar o comprovante. Obrigado!';
  window.open('https://wa.me/'+tel+'?text='+encodeURIComponent(msg),'_blank','noopener');
}

/* ---------- módulo Cadastro (clientes) ---------- */
function viewClientes(){
  const list=Object.entries(S.clientes).sort((a,b)=>(a[1].nome||'').localeCompare(b[1].nome||'','pt-BR'));
  const body=h('tbody',null,list.length?list.map(([id,c])=>rowEl(null,[
    h('span',{class:'name'},c.nome||'Sem nome'),
    c.razao||'—',c.doc||'—',c.responsavel||'—',c.telefone||'—',c.email||'—',
    c.dataEntrada?fmtDate(c.dataEntrada):'—',
    c.formAt?h('span',{class:'st recebido'},'Preenchido pelo cliente'):h('span',null,'')
  ],()=>openM('cliente',id))):h('tr',{class:'empty'},h('td',{colspan:'8'},'Nenhum cliente ainda. Use "Cadastrar cliente" ou envie o link de cadastro.')));
  return h('section',{class:'fin-sec fill'},
    h('div',{class:'fin-sec-head'},h('span',{class:'dot',style:'background:var(--c-semana)'}),h('h2',null,'Clientes'),h('span',{class:'sum'},list.length)),
    h('div',{class:'tbl-wrap'},h('table',{class:'tbl'},
      h('thead',null,h('tr',null,['Cliente','Razão social','CPF/CNPJ','Responsável','Telefone','E-mail','Entrada',''].map(x=>h('th',null,x)))),body)));
}
function formLink(token){ return new URL('cadastro.html?t='+encodeURIComponent(token),location.href.split('#')[0]).href; }
function copyLink(token){
  const url=formLink(token);
  (navigator.clipboard?navigator.clipboard.writeText(url):Promise.reject()).then(()=>toast('Link copiado. Envie para o cliente.'),()=>prompt('Copie o link do formulário:',url));
}

/* ---------- modais ---------- */
function openM(type,id){
  const src=id&&id!=='new'?S[{receita:'receitas',despesa:'despesas',cartao:'cartoes',cliente:'clientes'}[type]]?.[id]:null;
  let draft;
  if(type==='receita') draft=src?{...src}:{name:'',clientId:'',total:'',n:1,first:curYM===todayStr().slice(0,7)?todayStr():curYM+'-10',received:{}};
  else if(type==='despesa') draft=src?{...src,...(recur(src)&&src.first?{amount:desVal(src,desKFrom(src,curYM))}:{})}:{name:'',amount:'',kind:'mensal',n:2,first:curYM===todayStr().slice(0,7)?todayStr():curYM+'-10',end:'',method:'pix',cardId:Object.keys(S.cartoes)[0]||'',paid:{}};
  else if(type==='cartao') draft=src?{...src}:{name:'',last4:'',dueDay:10,closingDay:3,limit:'',paid:{}};
  else if(type==='cliente') draft=src?{...src}:{nome:'',doc:'',razao:'',responsavel:'',telefone:'',email:'',endereco:'',dataEntrada:todayStr(),cep:'',rua:'',numero:'',complemento:'',bairro:'',cidade:'',uf:''};  else if(type==='saldo') draft={value:balance()};
  else if(type==='config') draft={taxRate:cfg.taxRate||0};
  M={type,id:id||null,draft,ym:curYM};
  lastCep=String(draft&&draft.cep||'').replace(/\D/g,'');
  renderM(true);
}
function closeM(){ M=null; document.getElementById('modal-root').replaceChildren(); }
function bind(key,el,num){ el.addEventListener('input',()=>{ M.draft[key]=num?el.value:el.value; }); return el; }
function inp(key,type,attrs){ return bind(key,h('input',{class:'input',type:type||'text',id:'m-'+key,value:M.draft[key]==null?'':M.draft[key],...(attrs||{})})); }
function selEl(key,opts,onch){
  const s=h('select',{class:'input',id:'m-'+key},opts.map(([v,l])=>h('option',{value:v,selected:String(M.draft[key])===String(v)?'selected':null},l)));
  s.addEventListener('change',()=>{ M.draft[key]=s.value; if(onch) renderM(); });
  return s;
}
const F=(label,key,el,full)=>h('div',{class:'field'+(full?' full':'')},h('label',{for:'m-'+key},label),el);

/* Endereço: busca pelo CEP (ViaCEP) e texto completo montado a partir dos campos. */
const UFS=['AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO'];
function fullAddr(a){
  return [[a.rua,a.numero].filter(Boolean).join(', ')+(a.complemento?' - '+a.complemento:''),a.bairro,
    [a.cidade,a.uf].filter(Boolean).join('/'),a.cep?'CEP '+a.cep:''].filter(Boolean).join(', ');
}
let lastCep='';
function cepLookup(el){
  const dg=el.value.replace(/\D/g,'').slice(0,8);
  el.value=dg.length>5?dg.slice(0,5)+'-'+dg.slice(5):dg; M.draft.cep=el.value;
  const hint=document.getElementById('m-cep-hint');
  if(dg.length!==8||dg===lastCep) return;
  lastCep=dg; if(hint) hint.textContent='Buscando endereço…';
  const draft=M.draft;
  fetch('https://viacep.com.br/ws/'+dg+'/json/').then(r=>r.json()).then(a=>{
    if(!M||M.draft!==draft) return;
    if(a.erro){ if(hint) hint.textContent='CEP não encontrado. Preencha manualmente.'; return; }
    const set=(k,v)=>{ if(!v) return; draft[k]=v; const i=document.getElementById('m-'+k); if(i) i.value=v; };
    set('rua',a.logradouro); set('bairro',a.bairro); set('cidade',a.localidade); set('uf',a.uf);
    if(hint) hint.textContent='Endereço encontrado. Confira e informe o número.';
    document.getElementById(a.logradouro?'m-numero':'m-rua')?.focus();
  }).catch(()=>{ lastCep=''; if(hint) hint.textContent='Não foi possível buscar o CEP. Preencha manualmente.'; });
}

function renderM(fresh){
  inModal=true;               // no formulário os valores aparecem sempre, para dar para editar
  try{ renderModalBody(fresh); }finally{ inModal=false; }
}
function renderModalBody(fresh){
  const root=document.getElementById('modal-root');
  const d=M.draft, t=M.type, isNew=M.id==='new';
  const focusId=document.activeElement&&document.activeElement.id;
  let title='', body=[], foot=[];
  const saveBtn=fn=>h('button',{type:'button',class:'btn btn-primary',onclick:fn},'Salvar');
  const delBtn=fn=>h('button',{type:'button',class:'link-danger',onclick:fn},'Excluir');

  if(t==='receita'){
    title=isNew?'Nova receita':'Receita';
    const n=Math.max(1,parseInt(d.n)||1);
    const clientOpts=[['','— Sem cliente —'],...Object.entries(S.clientes).sort((a,b)=>(a[1].nome||'').localeCompare(b[1].nome||'')).map(([id,c])=>[id,c.nome||'Sem nome'])];
    body.push(h('div',{class:'fields four'},
      F('Nome do projeto','name',inp('name','text',{placeholder:'Ex.: Site institucional'}),true),
      F('Cliente','clientId',selEl('clientId',clientOpts)),
      F('Valor total (R$)','total',inp('total','number',{min:'0',step:'0.01',inputmode:'decimal'})),
      F('Quantidade de parcelas','n',inp('n','number',{min:'1',step:'1'})),
      F('Data do 1º recebimento','first',inp('first','date'))));
    body.push(h('p',{class:'calc'},'Valor mensal: ',h('strong',null,brl((+d.total||0)/n)),n>1?' · última parcela em '+(d.first?fmtDate(addMonths(d.first,n-1)):'—'):''));
    if(!isNew&&d.first){
      const o=recOcc(d,M.ym);
      if(o) body.push(payToggle(o.got,'Parcela '+(o.k+1)+'/'+o.n+' de '+ymLabel(M.ym)+' recebida',brl(o.val)+' · '+fmtDate(o.date),on=>{ const rec={...(d.received||{})}; if(on) rec[o.k]=nowIso(); else delete rec[o.k]; d.received=rec; }));
      const late=o&&o.status==='atrasado';
      if(late) foot.push(h('button',{type:'button',class:'btn-wa',onclick:()=>cobrar(d,o)},'Cobrar no WhatsApp'));
    }
    if(!isNew) foot.unshift(delBtn(()=>{ if(confirm('Excluir a receita "'+(d.name||'')+'" e todas as parcelas?')){ del('receitas',M.id); closeM(); toast('Receita excluída'); } }));
    foot.push(saveBtn(()=>{
      if(!d.name.trim()){ focus('m-name','Dê um nome ao projeto'); return; }
      if(!(+d.total>0)){ focus('m-total','Informe o valor total'); return; }
      if(!d.first){ focus('m-first','Informe a data do 1º recebimento'); return; }
      const id=isNew?newId():M.id;
      put('receitas',id,{...d,name:d.name.trim(),total:r2(d.total),n:Math.max(1,parseInt(d.n)||1),updatedAt:nowIso(),createdAt:d.createdAt||nowIso()});
      closeM(); toast('Receita salva');
    }));
  }
  else if(t==='despesa'){
    title=isNew?'Nova despesa':'Despesa';
    const cards=Object.entries(S.cartoes);
    const fields=[
      F('Nome da despesa','name',inp('name','text',{placeholder:'Ex.: Adobe Creative Cloud'}),true),
      F(d.kind==='parcelada'?'Valor da parcela (R$)':d.kind==='anual'?'Valor anual (R$)':d.kind==='unica'?'Valor (R$)':'Valor mensal (R$)','amount',inp('amount','number',{min:'0',step:'0.01',inputmode:'decimal'})),
      F('Tipo','kind',selEl('kind',Object.entries(KINDS),true))];
    if(d.kind==='parcelada') fields.push(F('Quantidade de parcelas','n',inp('n','number',{min:'1',step:'1'})));
    fields.push(F(d.method==='cartao'?'Mês da 1ª fatura':'Data do 1º vencimento','first',inp('first','date')));
    if(recur(d)) fields.push(F('Encerrar em (opcional)','end',inp('end','date')));
    const src0=!isNew&&S.despesas[M.id];
    fields.push(F('Forma de pagamento','method',selEl('method',Object.entries(METHODS),true)));
    if(d.method==='cartao') fields.push(F('Cartão','cardId',cards.length?selEl('cardId',cards.map(([id,c])=>[id,(c.name||'Cartão')+(c.last4?' •••• '+c.last4:'')])):h('button',{type:'button',class:'btn',onclick:()=>{ closeM(); openM('cartao','new'); }},'Cadastrar um cartão primeiro')));
    body.push(h('div',{class:'fields four'},fields));
    const taxCb=h('input',{type:'checkbox',checked:isTax(d)?'checked':null});
    taxCb.addEventListener('change',()=>{ d.tax=taxCb.checked; });
    body.push(h('label',{class:'pay-toggle'},taxCb,h('span',null,'É imposto'),h('small',null,'DAS, DARF, ISS… entra no card de Impostos')));
    if(src0&&recur(src0)&&recur(d)&&src0.kind===d.kind&&src0.first===d.first)
      body.push(h('p',{class:'m-note'},'Valor variável: mudar o valor vale a partir de '+ymLabel(ymOf(desInst(d,desKFrom(d,M.ym)).date))+' e para os próximos meses. Os meses anteriores mantêm o valor que tinham.'));
    if(d.method==='cartao') body.push(h('p',{class:'m-note'},'Itens no cartão aparecem embaixo da fatura e não somam nas despesas: só o total da fatura conta.'));
    else if(!isNew&&d.first){
      const o=desOcc(d,M.ym);
      if(o) body.push(payToggle(o.got,'Pago em '+ymLabel(M.ym),brl(o.val)+' · vence '+fmtDate(o.date),on=>{ const p={...(d.paid||{})}; if(on) p[o.k]=nowIso(); else delete p[o.k]; d.paid=p; }));
    }
    if(!isNew) foot.push(delBtn(()=>{ if(confirm('Excluir a despesa "'+(d.name||'')+'"?')){ del('despesas',M.id); closeM(); toast('Despesa excluída'); } }));
    foot.push(saveBtn(()=>{
      if(!d.name.trim()){ focus('m-name','Dê um nome à despesa'); return; }
      if(String(d.amount??'').trim()===''||!(+d.amount>=0)){ focus('m-amount','Informe o valor (pode ser 0)'); return; }
      if(!d.first){ focus('m-first','Informe a data'); return; }
      if(d.method==='cartao'&&!S.cartoes[d.cardId]){ toast('Escolha ou cadastre um cartão'); return; }
      const id=isNew?newId():M.id;
      let vals=null;
      if(src0&&recur(src0)&&recur(d)&&src0.kind===d.kind&&src0.first===d.first){
        // Mudou o valor: grava a partir da ocorrência do mês aberto; as anteriores ficam como estavam.
        const k0=desKFrom(d,M.ym), nv=r2(d.amount);
        vals={...(src0.vals||{0:+src0.amount||0})};
        if(desVal(src0,k0)!==nv){ for(const x of Object.keys(vals)) if(+x>=k0) delete vals[x]; vals[k0]=nv; }
      }
      put('despesas',id,{...d,vals,tax:isTax(d),name:d.name.trim(),amount:r2(d.amount),n:Math.max(1,parseInt(d.n)||1),cardId:d.method==='cartao'?d.cardId:'',updatedAt:nowIso(),createdAt:d.createdAt||nowIso()});
      closeM(); toast('Despesa salva');
    }));
  }
  else if(t==='cartao'){
    title=isNew?'Novo cartão':'Cartão de crédito';
    body.push(h('div',{class:'fields four'},
      F('Nome do cartão','name',inp('name','text',{placeholder:'Ex.: Nubank PJ'})),
      F('Final (4 últimos dígitos)','last4',inp('last4','text',{maxlength:'4',inputmode:'numeric',pattern:'[0-9]*',autocomplete:'off'})),
      F('Dia do vencimento','dueDay',inp('dueDay','number',{min:'1',max:'31'})),
      F('Dia do fechamento','closingDay',inp('closingDay','number',{min:'1',max:'31'})),
      F('Limite (R$)','limit',inp('limit','number',{min:'0',step:'0.01'}))));
    body.push(h('p',{class:'m-note'},'Guarde só os 4 últimos dígitos. Nunca o número completo nem o código de segurança.'));
    if(!isNew){
      const inv=invoice(M.id,M.ym);
      if(inv) body.push(payToggle(!!(d.paid&&d.paid[M.ym]),'Fatura de '+ymLabel(M.ym)+' paga',brl(inv.total)+' · '+inv.items.length+' itens · vence '+fmtDate(inv.due),on=>{ const p={...(d.paid||{})}; if(on) p[M.ym]=nowIso(); else delete p[M.ym]; d.paid=p; }));
      foot.push(delBtn(()=>{
        if(Object.values(S.despesas).some(x=>x.method==='cartao'&&x.cardId===M.id)){ toast('Mova ou exclua os itens deste cartão antes'); return; }
        if(confirm('Excluir o cartão "'+(d.name||'')+'"?')){ del('cartoes',M.id); closeM(); toast('Cartão excluído'); }
      }));
    }
    foot.push(saveBtn(()=>{
      if(!d.name.trim()){ focus('m-name','Dê um nome ao cartão'); return; }
      const l4=String(d.last4||'').replace(/\D/g,'').slice(-4);
      const id=isNew?newId():M.id;
      put('cartoes',id,{...d,name:d.name.trim(),last4:l4,dueDay:parseInt(d.dueDay)||10,closingDay:parseInt(d.closingDay)||1,limit:d.limit===''?'':r2(d.limit),updatedAt:nowIso()});
      closeM(); toast('Cartão salvo');
    }));
  }
  else if(t==='cliente'){
    title=isNew?'Cadastrar cliente':(d.nome||'Cliente');
    body.push(h('div',{class:'fields four'},
      F('Nome','nome',inp('nome','text'),true),
      F('CPF/CNPJ','doc',inp('doc','text',{inputmode:'numeric'})),
      F('Razão social','razao',inp('razao','text')),
      F('Responsável','responsavel',inp('responsavel','text')),
      F('Telefone (WhatsApp)','telefone',inp('telefone','tel',{placeholder:'(11) 99999-9999'})),
      F('E-mail','email',inp('email','email')),
      F('Data de entrada','dataEntrada',inp('dataEntrada','date'))));
    const cepIn=inp('cep','text',{inputmode:'numeric',maxlength:'9',placeholder:'00000-000'});
    cepIn.addEventListener('input',()=>cepLookup(cepIn));
    body.push(h('span',{class:'sec-label'},'Endereço'),
      h('div',{class:'fields four'},
        h('div',{class:'field'},h('label',{for:'m-cep'},'CEP'),cepIn,h('span',{class:'m-note',id:'m-cep-hint'},'Digite o CEP para preencher o endereço.')),
        h('div',{class:'field'}),
        F('Rua','rua',inp('rua','text'),true),
        F('Número','numero',inp('numero','text')),
        F('Complemento','complemento',inp('complemento','text',{placeholder:'Apto, sala, bloco…'})),
        F('Bairro','bairro',inp('bairro','text')),
        F('Cidade','cidade',inp('cidade','text')),
        F('Estado','uf',selEl('uf',[['','Selecione'],...UFS.map(u=>[u,u])]))));
    if(d.endereco&&!d.rua) body.push(h('p',{class:'m-note'},'Endereço antigo (texto livre): '+d.endereco));
    const PV=window.PROJ_VIEW;
    if(PV&&PV.logoField) body.push(PV.logoField(d,{rerender:()=>renderM(),toast}));
    if(PV&&PV.portalField) body.push(PV.portalField(d,{toast}));
    const portalErr=()=>PV&&PV.portalCheck?PV.portalCheck(d,isNew?'':M.id,S.clientes):'';
    const portalOut=()=>({portalSenha:PV&&PV.portalNorm?PV.portalNorm(d.portalSenha):(d.portalSenha||''),portalHash:PV&&PV.portalNorm&&PV.portalNorm(d.portalSenha)?(d.portalHash||''):''});
    if(d.formAt) body.push(h('p',{class:'m-note'},'Dados enviados pelo próprio cliente em '+fmtDate(d.formAt.slice(0,10))+'.'));
    if(!isNew) foot.push(delBtn(()=>{ if(confirm('Excluir o cliente "'+(d.nome||'')+'"?')){ del('clientes',M.id); closeM(); toast('Cliente excluído'); } }));
    foot.push(h('button',{type:'button',class:'btn',onclick:()=>{
      const pe=portalErr(); if(pe){ toast(pe); return; }
      const id=isNew?newId():M.id;
      const token=d.formToken||('f'+newId().slice(1)+Math.random().toString(36).slice(2,8));
      put('clientes',id,{...d,...portalOut(),nome:(d.nome||'').trim(),formToken:token,updatedAt:nowIso()});
      M.id=id; M.draft={...S.clientes[id]};
      copyLink(token); renderM();
    }},'Copiar link do formulário'));
    foot.push(saveBtn(()=>{
      if(!(d.nome||'').trim()){ focus('m-nome','Informe o nome'); return; }
      const pe=portalErr(); if(pe){ focus('pm-portal',pe); return; }
      const id=isNew?newId():M.id;
      const addr=fullAddr(d);
      put('clientes',id,{...d,...portalOut(),nome:d.nome.trim(),endereco:addr||d.endereco||'',updatedAt:nowIso(),createdAt:d.createdAt||nowIso()});
      closeM(); toast('Cliente salvo');
    }));
  }
  else if(t==='saldo'){
    title='Ajustar saldo atual';
    body.push(F('Saldo atual na conta (R$)','value',inp('value','number',{step:'0.01'})));
    body.push(h('p',{class:'m-note'},'Informe o saldo do extrato agora. Daqui em diante o sistema soma o que você marcar como recebido e desconta o que marcar como pago.'));
    foot.push(saveBtn(()=>{ putCfg({balanceBase:r2(d.value),balanceAt:nowIso()}); closeM(); toast('Saldo atualizado'); }));
  }
  else if(t==='config'){
    title='Alíquota de impostos';
    body.push(F('Alíquota sobre as entradas (%)','taxRate',inp('taxRate','number',{min:'0',max:'100',step:'0.01'})));
    body.push(h('p',{class:'m-note'},'Usada para estimar impostos (ex.: Simples Nacional). Se você já lança o imposto como despesa, deixe 0 para não contar duas vezes.'));
    foot.push(saveBtn(()=>{ putCfg({taxRate:Math.max(0,+d.taxRate||0)}); closeM(); toast('Alíquota salva'); }));
  }

  const modal=h('div',{class:'modal',role:'dialog','aria-modal':'true','aria-label':title},
    h('div',{class:'m-head'},h('h2',{class:'m-title',style:'border:0;background:none'},title),
      h('button',{type:'button',class:'icon-btn','aria-label':'Fechar',html:ICON.x,onclick:closeM})),
    h('div',{class:'m-body'},body),
    h('div',{class:'m-foot'},foot.filter(x=>x&&x.classList&&x.classList.contains('link-danger')),h('span',{class:'spacer'}),foot.filter(x=>x&&!(x.classList&&x.classList.contains('link-danger')))));
  const ov=h('div',{class:'overlay',onclick:e=>{ if(e.target===ov) closeM(); }},modal);
  root.replaceChildren(ov);
  const f=document.getElementById(fresh?(modal.querySelector('input,select')||{}).id:focusId);
  if(f) f.focus({preventScroll:true});
  // campos que mudam o cálculo exibido
  ['m-total','m-n'].forEach(k=>{ const el=document.getElementById(k); if(el) el.addEventListener('change',()=>renderM()); });
}
// Sem escolha manual, reconhece impostos pelo nome.
function isTax(d){ return typeof d.tax==='boolean'?d.tax:/\b(das|darf|iss|inss|irpj|csll|pis|cofins|imposto|simples nacional)\b/i.test(d.name||''); }
function payToggle(on,label,sub,set){
  const cb=h('input',{type:'checkbox',checked:on?'checked':null});
  cb.addEventListener('change',()=>set(cb.checked));
  return h('label',{class:'pay-toggle'},cb,h('span',null,label),h('small',null,sub));
}
function focus(id,msg){ const el=document.getElementById(id); if(el) el.focus(); toast(msg); }

/* ---------- formulários enviados pelos clientes ---------- */
// O cliente grava em clientForms/{token}; aqui os dados entram no cadastro e o envio é apagado.
function absorbForm(token,data){
  const fields=['nome','doc','razao','responsavel','telefone','email','endereco','dataEntrada','cep','rua','numero','complemento','bairro','cidade','uf'];
  const clean={}; fields.forEach(k=>{ const v=String(data[k]||'').trim(); if(v) clean[k]=v; });
  let entry=Object.entries(S.clientes).find(([,c])=>c.formToken===token);
  const id=entry?entry[0]:'c_'+token;
  const before=entry?entry[1]:(S.clientes[id]||{createdAt:nowIso(),formToken:token});
  put('clientes',id,{...before,...clean,formAt:nowIso(),updatedAt:nowIso()});
  writing=writing.then(()=>fdb.collection('clientForms').doc(token).delete()).catch(()=>{});
  toast('Novo cadastro recebido: '+(clean.nome||'cliente'));
}

/* ---------- tarefas automáticas no TO-DO ---------- */
// 3 dias antes de um recebimento: "Solicitar e enviar NF · cliente".
// 3 dias antes de um pagamento (ou vencimento da fatura do cartão): "Pagamento da conta · despesa".
// A tarefa vence na própria data. Cada uma é criada uma vez só (fica anotada em meta/financeiro.autoTasks),
// então, se alguém excluir a tarefa no TO-DO, ela não volta.
const LEAD=3;
let tasksOk=false, autoBusy=false;
function taskStatus(due){ return due<=todayStr()?'hoje':'semana'; }   // sempre vence em até 3 dias
function inWindow(date){ const t=todayStr(); return date>=t&&date<=ymd(new Date(Date.now()+LEAD*864e5)); }
let allLoaded=false;   // só roda com tudo do servidor carregado, para não recriar o que já foi feito
// Descrição da tarefa de NF: e-mail pronto para pedir a emissão (dado que faltar no cadastro fica com o marcador).
function nfText(cl,who,r,o){
  const v=(x,ph)=>(x&&String(x).trim())||'['+ph+']';
  const addr=cl.rua?fullAddr(cl):cl.endereco;
  return 'Assunto: Emissão de NF – '+who+'\n\n'+
    'Olá, tudo bem?\nTime, preciso da emissão de uma nota fiscal:\n\n'+
    '- '+v(cl.razao||cl.nome,'RAZÃO SOCIAL DO CLIENTE')+'\n'+
    '- CNPJ: '+v(cl.doc,'CNPJ')+'\n'+
    '- '+v(addr,'ENDEREÇO COMPLETO')+'\n'+
    '- Contato: '+v(cl.responsavel,'NOME DO CONTATO')+', '+v(cl.email,'E-MAIL')+'\n'+
    '- Valor: '+brlRaw(o.val).replace(/ /g,' ')+'\n'+
    '- Vencimento: '+fmtDate(o.date)+'\n'+
    '- Observação para a NF:\n\n'+
    '"Prestação de serviços de '+v(r.name,'NOME DO PROJETO')+'.\n'+
    'Parcela '+(o.k+1)+'/'+o.n+'."';
}
function runAutoTasks(){
  if(!allLoaded||!tasksOk||autoBusy) return;
  autoBusy=true;
  try{
    const tasks=A.getTasks();
    const done={...(cfg.autoTasks||{})};
    const made=[];
    const want=(id,due,data,log)=>{
      if(done[id]||tasks[id]) return;
      due=A.bizBefore(due);   // sábado/domingo → sexta anterior
      A.addTask(id,{...data,due,status:taskStatus(due),owner:'Danilo'},log);
      done[id]=todayStr(); made.push(data.title);
    };
    const yms=[todayStr().slice(0,7),ymAdd(todayStr().slice(0,7),1)];
    for(const ym of yms){
      for(const [id,r] of Object.entries(S.receitas)){
        const o=recOcc(r,ym); if(!o||o.got||!inWindow(o.date)) continue;
        const cl=S.clientes[r.clientId];
        const who=(cl&&(cl.nome||cl.razao))||r.name||'cliente';
        want('auto_nf_'+id+'_'+o.k,o.date,{title:'Solicitar e enviar NF · '+who,description:nfText(cl||{},who,r,o)},'Criada pelo Financeiro (NF)');
      }
      for(const [id,d] of Object.entries(S.despesas)){
        if(d.method==='cartao') continue;           // itens do cartão são pagos pela fatura
        const o=desOcc(d,ym); if(!o||o.got||!inWindow(o.date)) continue;
        want('auto_pg_'+id+'_'+o.k,o.date,{finPay:{kind:'des',id,k:o.k},title:'Pagamento da conta · '+(d.name||'despesa'),
          description:'Valor: '+brlRaw(o.val)+'\nVencimento: '+fmtDate(o.date)+'\nForma: '+(METHODS[d.method]||'—')+'.\n\nCriada automaticamente pelo Financeiro.'},'Criada pelo Financeiro (pagamento)');
      }
      for(const cid of Object.keys(S.cartoes)){
        const inv=invoice(cid,ym); if(!inv||!inv.total||inv.got||!inWindow(inv.due)) continue;
        const c=inv.c;
        want('auto_pg_card_'+cid+'_'+ym,inv.due,{finPay:{kind:'card',id:cid,ym},title:'Pagamento da conta · Fatura '+(c.name||'cartão')+(c.last4?' •••• '+c.last4:''),
          description:'Total da fatura: '+brlRaw(inv.total)+' ('+inv.items.length+' itens)\nVencimento: '+fmtDate(inv.due)+'.\n\nCriada automaticamente pelo Financeiro.'},'Criada pelo Financeiro (fatura)');
      }
    }
    if(made.length){
      // guarda só os últimos 90 dias de registros
      const cut=ymd(new Date(Date.now()-90*864e5));
      for(const k in done) if(done[k]<cut) delete done[k];
      putCfg({autoTasks:done});
      toast(made.length===1?'Tarefa criada no TO-DO: '+made[0]:made.length+' tarefas criadas no TO-DO');
    }
  }finally{ autoBusy=false; }
}
function scheduleAutoTasks(){
  const now=new Date(), next=new Date(now); next.setHours(24,0,20,0);
  setTimeout(()=>{ runAutoTasks(); scheduleAutoTasks(); },next-now);
}
A.tasksReady.then(()=>{ tasksOk=true; runAutoTasks(); scheduleAutoTasks(); });

/* ---------- ligação com o banco ---------- */
document.querySelectorAll('#fin-tabs button').forEach(b=>b.addEventListener('click',()=>{ tab=b.dataset.t; try{ localStorage.setItem('remind-fin-tab',tab); }catch(e){} render(); }));
try{ const t=localStorage.getItem('remind-fin-tab'); if(['geral','receitas'].includes(t)) tab=t; }catch(e){}
document.addEventListener('keydown',e=>{ if(e.key==='Escape'&&M) closeM(); });
A.onLeave.push(()=>{ M=null; });
// Usado pelo módulo Projetos: lê e grava a receita ligada a um projeto.
A.fin={receita:id=>S.receitas[id]||null,saveReceita:(id,data)=>put('receitas',id,data),loaded:()=>loaded,
  // Apaga as receitas de um projeto excluído (a ligada por id e qualquer outra marcada com o projeto).
  removeProjeto:(projetoId,receitaId)=>{
    const ids=Object.keys(S.receitas).filter(k=>k===receitaId||S.receitas[k].projetoId===projetoId);
    ids.forEach(k=>del('receitas',k)); return ids.length;
  }};
// Botão "Pago" no card do TO-DO criado como conta a pagar: dá baixa na conta.
function payRef(tid,t){
  if(t&&t.finPay&&t.finPay.id) return t.finPay;
  let m=/^auto_pg_card_(.+)_(\d{4}-\d{2})$/.exec(tid||''); if(m) return {kind:'card',id:m[1],ym:m[2]};
  m=/^auto_pg_(.+)_(\d+)$/.exec(tid||''); if(m) return {kind:'des',id:m[1],k:+m[2]};
  return null;
}
A.payTask={
  is:(tid,t)=>!!payRef(tid,t),
  pay:(tid,t)=>{
    const f=payRef(tid,t); if(!f) return false;
    if(f.kind==='card'){
      const c=S.cartoes[f.id]; if(!c) return false;
      if(!(c.paid||{})[f.ym]) put('cartoes',f.id,{...c,paid:{...(c.paid||{}),[f.ym]:nowIso()}});
    }else{
      const d=S.despesas[f.id]; if(!d) return false;
      if(!(d.paid||{})[f.k]) put('despesas',f.id,{...d,paid:{...(d.paid||{}),[f.k]:nowIso()}});
    }
    return true;
  }};
// Usado pelo módulo Projetos: abre o cadastro de um cliente novo no módulo Cadastro.
A.openCliente=()=>{ A.go('cadastro'); render(); openM('cliente','new'); };

A.whenDb.then(db=>{
  fdb=db;
  const n1=document.getElementById('fin-note'), n2=document.getElementById('cad-note');
  const note={set textContent(t){ n1.textContent=t; if(n2) n2.textContent=t; }};
  if(!db){
    try{ const x=JSON.parse(localStorage.getItem(LKEY)||'{}'); for(const k in S) S[k]=x[k]||{}; if(x.cfg) cfg={...cfg,...x.cfg}; }catch(e){}
    loaded=true; allLoaded=true; note.textContent='Salvando só neste navegador'; render(); return;
  }
  const pending=new Set([...Object.keys(COLS),'meta']);
  const markLoaded=k=>{ if(!pending.delete(k)) return; if(!pending.size){ note.textContent=''; allLoaded=true; } };
  for(const [kind,col] of Object.entries(COLS)){
    db.collection(col).onSnapshot(snap=>{
      const next={}; snap.docs.forEach(d=>{ next[d.id]=d.data(); }); S[kind]=next;
      if(!snap.metadata.fromCache) markLoaded(kind);
      loaded=true; render();
    },()=>{ note.textContent='Não foi possível carregar o financeiro'; });
  }
  db.doc('meta/financeiro').onSnapshot(s=>{ if(s.exists) cfg={...cfg,...s.data()}; if(!s.metadata.fromCache) markLoaded('meta'); loaded=true; render(); },()=>{});
  // Espera os clientes carregarem antes de juntar os envios, para não duplicar.
  let forms=[];
  const flush=()=>{ if(pending.has('clientes')) return; const f=forms; forms=[]; f.forEach(([id,data])=>absorbForm(id,data)); };
  db.collection('clientForms').onSnapshot(snap=>{ forms=snap.docs.map(d=>[d.id,d.data()]); flush(); },()=>{});
  db.collection('clientes').onSnapshot(()=>setTimeout(flush,0),()=>{});
});
})();
