/* Projetos especiais: aparecem como card em Projetos, mas abrem uma página própria.
   Só visualização e organização: não usam templates, etapas, portal do cliente nem Financeiro.
   Hoje: Portal 1banda (documento especiais/1banda no Firestore). */
(function(){
'use strict';
const A=window.APP, V=window.PROJ_VIEW; if(!A||!V) return;
const {h,toast,newId}=A;
const MT=()=>window.MT_API;
const ID='1banda', DOC='especiais/'+ID, LKEY='remind-esp-'+ID, UKEY='remind-esp-ui';
const rid=()=>'x'+newId().slice(1);

const DEF={
  nome:'Portal 1banda', cliente:'1banda', inicio:'2026-12-22',
  kanban:[],
  redes:[
    {id:'r1',rede:'Site',perfil:'1banda.com',url:'https://1banda.com'},
    {id:'r2',rede:'Instagram',perfil:'@portal1banda',url:'https://www.instagram.com/portal1banda/'},
    {id:'r3',rede:'TikTok',perfil:'@portal1banda',url:'https://www.tiktok.com/@portal1banda'},
    {id:'r4',rede:'YouTube',perfil:'@portal1banda',url:'https://www.youtube.com/@portal1banda'},
    {id:'r5',rede:'Facebook',perfil:'1banda',url:'https://www.facebook.com/783544994831406'}
  ],
  ferramentas:[],
  ga:'',                      // ID da propriedade GA4 do 1banda.com (o site ainda não tem tag)
  ig:'17841470521171371',     // Instagram profissional @portal1banda
  fb:'783544994831406'        // Página do Facebook 1banda
};
const COLS=[{id:'backlog',name:'Backlog',color:'var(--c-backlog)'},{id:'doing',name:'Em andamento',color:'var(--c-hoje)'},{id:'done',name:'Concluído',color:'var(--c-concluido)'}];
const COBR=[{id:'mensal',name:'Mensal'},{id:'anual',name:'Anual'},{id:'unico',name:'Único'}];

let D={...DEF}, db=null, loaded=false;
let ui={doneOpen:false,mtab:'site',period:'28'};
try{ Object.assign(ui,JSON.parse(localStorage.getItem(UKEY)||'{}')); }catch(e){}
const saveUi=()=>{ try{ localStorage.setItem(UKEY,JSON.stringify(ui)); }catch(e){} };
// Rascunhos de edição (sobrevivem a redesenhos vindos do banco).
let edHead=null, edRedes=null, edTools=null, kbEdit='', kbAdd={backlog:'',doing:''}, gaDraft='';
const shown={};               // senhas visíveis nesta sessão

const isOpen=()=>A.route&&A.route.view==='projetos'&&A.route.sub===ID;
const rerender=()=>{ if(A.pjRender) A.pjRender(); };

/* ---------- dados ---------- */
function save(patch,msg){
  D={...D,...patch,updatedAt:new Date().toISOString()};
  rerender();
  if(!db){ try{ localStorage.setItem(LKEY,JSON.stringify(D)); }catch(e){} if(msg) toast(msg); return; }
  db.doc(DOC).set(D).then(()=>{ if(msg) toast(msg); },()=>toast('Não foi possível salvar. Tente de novo.'));
}
A.whenDb.then(x=>{
  db=x;
  if(!db){ try{ D={...DEF,...JSON.parse(localStorage.getItem(LKEY)||'{}')}; }catch(e){} loaded=true; rerender(); return; }
  db.doc(DOC).onSnapshot(s=>{ D=s.exists?{...DEF,...s.data()}:{...DEF}; loaded=true; rerender(); },()=>{});
});

/* ---------- utilidades ---------- */
const daysRunning=()=>{ const n=V.diffDays(D.inicio||V.todayStr(),V.todayStr())+1; return Math.max(0,n); };
const daysTxt=n=>n<=0?'Começa em breve':n===1?'1 dia':n.toLocaleString('pt-BR')+' dias';
const money=v=>(+v||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const parseMoney=v=>{ v=String(v||'').replace(/[^\d,.-]/g,''); if(v.includes(',')) v=v.replace(/\./g,'').replace(',','.'); return Math.round((+v||0)*100)/100; };
function safeUrl(u){
  u=String(u||'').trim(); if(!u) return '';
  if(!/^https?:\/\//i.test(u)){ if(/^[\w-]+(\.[\w-]+)+([/?#].*)?$/i.test(u)) u='https://'+u; else return ''; }
  try{ const x=new URL(u); return x.protocol==='https:'||x.protocol==='http:'?x.href:''; }catch(e){ return ''; }
}
function copy(txt,what){
  const ok=()=>toast(what+' copiado'), no=()=>toast('Não foi possível copiar');
  if(navigator.clipboard&&navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(ok,no); else no();
}
const SVG=p=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+p+'</svg>';
const I={
  left:SVG('<path d="M15 6l-6 6 6 6"/>'), right:SVG('<path d="M9 6l6 6-6 6"/>'),
  x:SVG('<path d="M6 6l12 12M18 6L6 18"/>'), eye:SVG('<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
  eyeOff:SVG('<path d="M3 3l18 18M10.6 5.1A10.8 10.8 0 0 1 12 5c6.4 0 10 7 10 7a17.6 17.6 0 0 1-3.2 4.1M6.6 6.6C3.9 8.4 2 12 2 12s3.6 7 10 7a9.8 9.8 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>'),
  copy:SVG('<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/>'),
  ext:SVG('<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>'),
  plus:SVG('<path d="M12 5v14M5 12h14"/>'), chev:SVG('<path d="M6 9l6 6 6-6"/>')
};
const ib=(icon,label,fn,cls)=>h('button',{type:'button',class:'esp-ib'+(cls?' '+cls:''),'aria-label':label,title:label,html:icon,onclick:fn});

/* ---------- card na lista de projetos ---------- */
function card(){
  const n=daysRunning(), k=D.kanban||[];
  const c=id=>k.filter(x=>x.col===id).length;
  return h('button',{type:'button',class:'pj-card esp-card',onclick:()=>{ location.hash='#projetos/'+ID; }},
    h('div',null,h('span',{class:'pj-label'},D.cliente||'1banda'),h('strong',{class:'pj-card-name'},D.nome||'Portal 1banda')),
    h('div',{class:'pj-card-mid'},
      h('div',{class:'esp-days sm'},h('strong',null,Math.max(0,n)),h('small',null,n===1?'dia':'dias')),
      h('div',{class:'pj-card-info'},h('span',null,c('doing')+' em andamento · '+c('backlog')+' no backlog'),
        h('small',null,'Projeto contínuo · '+c('done')+(c('done')===1?' tarefa concluída':' tarefas concluídas')))),
    h('div',{class:'pj-card-foot'},h('span',{html:V.IC.cal,style:'display:flex'}),'Início '+V.fmtDate(D.inicio),
      h('span',{class:'pj-tag esp'},'Contínuo')));
}

/* ---------- cabeçalho ---------- */
function head(){
  const n=daysRunning();
  const hero=h('section',{class:'pj-hero'},
    h('span',{class:'pj-label'},D.cliente||'1banda'));
  if(edHead){
    const d=edHead;
    hero.append(
      h('div',{class:'esp-head-ed'},
        h('label',null,h('span',{class:'pj-label'},'Nome do projeto'),h('input',{class:'input',value:d.nome,oninput:e=>{ d.nome=e.target.value; }})),
        h('label',null,h('span',{class:'pj-label'},'Início'),h('input',{class:'input',type:'date',value:d.inicio,oninput:e=>{ d.inicio=e.target.value; }})),
        h('div',{class:'esp-ed-act'},
          h('button',{type:'button',class:'btn btn-sm',onclick:()=>{ edHead=null; rerender(); }},'Cancelar'),
          h('button',{type:'button',class:'btn btn-sm btn-primary',onclick:()=>{
            if(!d.nome.trim()){ toast('Dê um nome para o projeto'); return; }
            if(!d.inicio){ toast('Informe a data de início'); return; }
            edHead=null; save({nome:d.nome.trim(),inicio:d.inicio},'Dados salvos'); }},'Salvar'))));
  }else{
    hero.append(
      h('h2',null,D.nome||'Portal 1banda'),
      h('div',{class:'pj-facts'},
        V.fact('Início',V.fmtDate(D.inicio),V.IC.cal),
        V.fact('Rodando há',daysTxt(n),V.IC.clock),
        V.fact('Modelo','Contínuo',V.IC.flag)),
      h('button',{type:'button',class:'btn-mini esp-head-btn',onclick:()=>{ edHead={nome:D.nome||'',inicio:D.inicio||''}; rerender(); }},'Editar dados'));
  }
  return h('div',{class:'pj-top'},hero,
    h('section',{class:'pj-prog esp-off','aria-label':'Progresso: projeto contínuo, sem percentual'},
      h('span',{class:'pj-label'},'Progresso'),
      V.ring(0),
      h('span',{class:'pj-prog-t'},'Projeto contínuo'),
      h('small',{class:'esp-off-t'},'Sem etapas para concluir. Acompanhe pelo kanban abaixo.')));
}

/* ---------- kanban ---------- */
let drag=null;   // id do card sendo arrastado
function moveTo(id,col,beforeId){
  const list=(D.kanban||[]).slice(), i=list.findIndex(x=>x.id===id); if(i<0) return;
  const [it]=list.splice(i,1);
  const was=it.col;
  const next={...it,col,doneAt:col==='done'?(it.doneAt||new Date().toISOString()):null};
  let j=beforeId?list.findIndex(x=>x.id===beforeId):-1;
  if(j<0){ // fim da coluna
    let last=-1; list.forEach((x,k)=>{ if(x.col===col) last=k; }); j=last+1;
    if(last<0) j=list.length;
  }
  list.splice(j,0,next);
  save({kanban:list},was!==col&&col==='done'?'Tarefa concluída':null);
}
// Mesmo visual do quadro do TO-DO (.col / .col-head / .col-body / .card), sem responsável nem data.
let kbOpenAdd='';   // coluna com o campo de nova tarefa aberto
function kbItem(x){
  if(kbEdit===x.id){
    const tit=h('input',{class:'input esp-kb-tit',value:x.text,'aria-label':'Título da tarefa'});
    const desc=h('textarea',{class:'input esp-kb-in',rows:3,placeholder:'Descrição (opcional)','aria-label':'Descrição da tarefa'},x.desc||'');
    const done=keep=>{ if(kbEdit!==x.id) return; const t=tit.value.trim(), d=desc.value.trim(); kbEdit='';
      if(keep&&t&&(t!==x.text||d!==(x.desc||''))) save({kanban:D.kanban.map(y=>y.id===x.id?{...y,text:t,desc:d}:y)}); else rerender(); };
    const keys=e=>{ if(e.key==='Escape'){ e.preventDefault(); e.stopPropagation(); done(false); }
      else if(e.key==='Enter'&&(e.target===tit||e.ctrlKey||e.metaKey)){ e.preventDefault(); done(true); } };
    const box=h('div',{class:'card esp-card-edit',onkeydown:keys},tit,desc,
      h('div',{class:'esp-kb-new-row'},h('span',{class:'esp-kb-hint'},'Ctrl+Enter salva · Esc cancela'),h('span',{class:'spacer'}),
        h('button',{type:'button',class:'btn-mini',onclick:()=>done(false)},'Cancelar'),
        h('button',{type:'button',class:'btn-mini primary',onclick:()=>done(true)},'Salvar')));
    box.addEventListener('focusout',e=>{ if(!box.contains(e.relatedTarget)) setTimeout(()=>{ if(!box.contains(document.activeElement)) done(true); }); });
    setTimeout(()=>{ if(tit.isConnected){ tit.focus(); tit.setSelectionRange(tit.value.length,tit.value.length); } });
    return box;
  }
  const c=h('div',{class:'card esp-kb-card'+(x.col==='done'?' is-done':''),draggable:'true','data-id':x.id,tabindex:'0',
      title:'Clique duas vezes para editar',ondblclick:e=>{ if(e.target.closest('button')) return; kbEdit=x.id; rerender(); },
      onkeydown:e=>{ if(e.key==='Enter'&&e.target===c){ e.preventDefault(); kbEdit=x.id; rerender(); } }},
    h('p',{class:'card-title'},x.text),
    x.desc?h('p',{class:'esp-kb-desc'},x.desc):null,
    h('div',{class:'esp-kb-del'},ib(I.x,'Excluir tarefa',()=>{ if(!confirm('Excluir a tarefa "'+x.text+'"?')) return; save({kanban:D.kanban.filter(y=>y.id!==x.id)},'Tarefa excluída'); },'danger')));
  c.addEventListener('dragstart',e=>{ drag=x.id; c.classList.add('dragging'); e.dataTransfer.effectAllowed='move'; try{ e.dataTransfer.setData('text/plain',x.id); }catch(_){} });
  c.addEventListener('dragend',()=>{ drag=null; c.classList.remove('dragging'); clearDrop(); });
  return c;
}
const clearDrop=()=>{ document.querySelectorAll('.esp-board .drop-line').forEach(e=>e.remove()); document.querySelectorAll('.esp-board .col-body.over').forEach(e=>e.classList.remove('over')); };
function kbAddBox(c){
  if(kbOpenAdd!==c.id) return h('button',{type:'button',class:'add-in-col',onclick:()=>{ kbOpenAdd=c.id; rerender(); }},'+ Nova tarefa');
  const dr=kbAdd[c.id]&&typeof kbAdd[c.id]==='object'?kbAdd[c.id]:{t:'',d:''};
  const inp=h('input',{class:'input esp-kb-tit',placeholder:'Título da tarefa','aria-label':'Título da nova tarefa em '+c.name,value:dr.t});
  const desc=h('textarea',{class:'input esp-kb-in',rows:2,placeholder:'Descrição (opcional)','aria-label':'Descrição da nova tarefa'},dr.d);
  const add=()=>{ const t=inp.value.trim(); if(!t){ inp.focus(); return; } const d=desc.value.trim(); kbAdd[c.id]={t:'',d:''};
    save({kanban:[...(D.kanban||[]),{id:rid(),text:t,desc:d,col:c.id,createdAt:new Date().toISOString()}]});
    const n=document.querySelector('.esp-board .col[data-col="'+c.id+'"] .esp-kb-new input'); if(n) n.focus(); };
  const close=()=>{ kbOpenAdd=''; kbAdd[c.id]={t:'',d:''}; rerender(); };
  const keep=()=>{ kbAdd[c.id]={t:inp.value,d:desc.value}; };
  inp.addEventListener('input',keep); desc.addEventListener('input',keep);
  const keys=e=>{ if(e.key==='Escape'){ e.stopPropagation(); close(); } else if(e.key==='Enter'&&(e.target===inp||e.ctrlKey||e.metaKey)){ e.preventDefault(); add(); } };
  setTimeout(()=>{ if(inp.isConnected&&!inp.closest('.esp-kb-new').contains(document.activeElement)) inp.focus(); });
  return h('div',{class:'card esp-kb-new',onkeydown:keys},inp,desc,
    h('div',{class:'esp-kb-new-row'},h('span',{class:'esp-kb-hint'},'Enter adiciona · Esc fecha'),h('span',{class:'spacer'}),
      h('button',{type:'button',class:'btn-mini',onclick:close},'Fechar'),
      h('button',{type:'button',class:'btn-mini primary',onclick:add},'Adicionar')));
}
function kbCol(c){
  const items=(D.kanban||[]).filter(x=>x.col===c.id);
  const isDone=c.id==='done', closed=isDone&&!ui.doneOpen;
  const body=h('div',{class:'col-body','data-col':c.id},
    closed?h('div',{class:'empty-col'},items.length?'Arraste um card para cá para concluir.':'Nada concluído ainda.')
      :items.length?items.map(kbItem):h('div',{class:'empty-col'},'Arraste tarefas para cá.'),
    !isDone?kbAddBox(c):null);
  const line=h('div',{class:'drop-line','aria-hidden':'true'});
  const beforeEl=y=>[...body.querySelectorAll('.esp-kb-card:not(.dragging)')].find(el=>{ const r=el.getBoundingClientRect(); return y<r.top+r.height/2; })||null;
  body.addEventListener('dragover',e=>{ if(!drag) return; e.preventDefault(); e.dataTransfer.dropEffect='move'; body.classList.add('over');
    if(closed) return;
    const b=beforeEl(e.clientY); if(b) body.insertBefore(line,b); else { const cs=body.querySelectorAll('.esp-kb-card'); cs.length?cs[cs.length-1].after(line):body.prepend(line); } });
  body.addEventListener('dragleave',e=>{ if(!body.contains(e.relatedTarget)){ body.classList.remove('over'); line.remove(); } });
  body.addEventListener('drop',e=>{ if(!drag) return; e.preventDefault();
    const b=!closed&&beforeEl(e.clientY); const id=drag; drag=null; clearDrop();
    moveTo(id,c.id,b?b.dataset.id:null); });
  return h('section',{class:'col'+(closed?' esp-col-closed':''),style:'--colc:'+c.color,'data-col':c.id},
    h('div',{class:'col-head'},h('span',{class:'dot'}),h('h2',null,c.name),h('span',{class:'n'},items.length),
      isDone?h('button',{type:'button',class:'esp-kb-toggle','aria-expanded':String(!closed),onclick:()=>{ ui.doneOpen=!ui.doneOpen; saveUi(); rerender(); }},
        closed?'Mostrar':'Recolher',h('span',{html:I.chev,class:'chev'})):null),
    body);
}
function kanban(){
  const k=D.kanban||[];
  return h('section',{class:'pj-group'},
    h('div',{class:'pj-group-head'},h('h3',null,'Kanban'),
      h('span',{class:'pj-kick-count'},k.filter(x=>x.col!=='done').length+' em aberto')),
    h('div',{class:'esp-board'+(ui.doneOpen?' done-open':'')},COLS.map(kbCol)),
    h('p',{class:'mt-fine'},'Arraste os cards entre as colunas. Clique duas vezes no card para editar.'));
}

/* ---------- métricas ---------- */
const M={cache:{},loading:{},err:{}};
const MPER=[{id:'7',name:'7 dias'},{id:'14',name:'14 dias'},{id:'28',name:'28 dias'}];
const MTABS=[{id:'site',name:'Site'},{id:'ig',name:'Instagram'},{id:'fb',name:'Facebook'},{id:'yt',name:'YouTube'},{id:'tt',name:'TikTok'},{id:'pin',name:'Pinterest'}];
const FSER=[{id:'views',name:'Visualizações'},{id:'reach',name:'Alcance'}];
let fSer=0;
const SSER=[{id:'activeUsers',name:'Usuários'},{id:'sessions',name:'Sessões'},{id:'screenPageViews',name:'Visualizações'}];
const ISER=[{id:'reach',name:'Alcance'},{id:'follows',name:'Novos seguidores'}];
let sSer=0, iSer=0;
const mkey=()=>ui.mtab+'|'+ui.period+'|'+(ui.mtab==='site'?D.ga:ui.mtab==='fb'?D.fb:ui.mtab==='yt'?'yt':ui.mtab==='tt'?'tt':D.ig);
const done=(key,fn)=>{ M.loading[key]=false; fn&&fn(); if(isOpen()) rerender(); };

async function loadSite(key){
  const api=MT(); M.loading[key]=true; M.err[key]=''; rerender();
  const R=api.ranges(ui.period), TOT=['activeUsers','newUsers','sessions','screenPageViews','engagementRate','averageSessionDuration'];
  try{
    const a=await api.gaRun(D.ga,[
      {dateRanges:[{...R.cur,name:'cur'},{...R.prev,name:'prev'}],metrics:TOT.map(name=>({name}))},
      {dateRanges:[R.cur],dimensions:[{name:'date'}],metrics:SSER.map(s=>({name:s.id})),orderBys:[{dimension:{dimensionName:'date'}}],limit:400},
      api.top('sessionDefaultChannelGroup','sessions',R,8),
      api.top('pagePath','screenPageViews',R,8),
      api.top('sessionSource','sessions',R,8)
    ]);
    const tot={cur:{},prev:{}};
    api.rows(a[0]).forEach(r=>{ const k=r.d[0]==='prev'?'prev':'cur'; TOT.forEach((m,i)=>tot[k][m]=r.m[i]); });
    const byDay={}; api.rows(a[1]).forEach(r=>{ byDay[r.d[0]]=r.m; });
    const daily=[]; for(let d=new Date(R.cur.startDate+'T00:00');api.ymd(d)<=R.cur.endDate;d=api.addDays(d,1)){ const k=api.ymd(d); daily.push({date:k,v:byDay[k.replace(/-/g,'')]||[0,0,0]}); }
    const list=rep=>api.rows(rep).map(r=>({label:r.d[0],value:r.m[0]}));
    M.cache[key]={at:new Date(),R,tot,daily,channels:list(a[2]),pages:list(a[3]),sources:list(a[4])};
  }catch(e){
    M.err[key]=e.message==='sem-acesso'?'A conta Google conectada não tem acesso a essa propriedade do Analytics. Confira o ID ou dê acesso de leitura a essa conta no GA4.'
      :e.message==='expirou'?'A conexão com o Google expirou. Reconecte na aba Métricas.'
      :'Não foi possível carregar os dados do site ('+e.message+').';
  }
  done(key);
}
async function loadIg(key){
  const api=MT(); M.loading[key]=true; M.err[key]=''; rerender();
  try{
    const id=D.ig, days=+ui.period, now=Math.floor(Date.now()/1000);
    const cur={since:now-days*86400,until:now}, prev={since:now-2*days*86400,until:now-days*86400};
    const TOT=['reach','views','accounts_engaged','total_interactions','profile_links_taps'];
    const totals=async R=>{ const o={}; (await api.igInsights(id+'/insights',TOT,{period:'day',metric_type:'total_value',...R})).forEach(m=>{ o[m.name]=m.total_value?+m.total_value.value||0:0; }); return o; };
    const [prof,tc,tp,series,media]=await Promise.all([
      api.graph(id,{fields:'username,profile_picture_url,followers_count,media_count'}),
      totals(cur),totals(prev),
      api.igInsights(id+'/insights',['reach','follower_count'],{period:'day',...cur}),
      api.graph(id+'/media',{fields:'id,caption,media_type,media_product_type,permalink,thumbnail_url,media_url,timestamp,like_count,comments_count',limit:12})
    ]);
    const byDay={};
    series.forEach(m=>(m.values||[]).forEach(v=>{ const d=api.ymd(new Date(Date.parse(v.end_time)-12*3600e3)); (byDay[d]=byDay[d]||[0,0])[m.name==='reach'?0:1]=+v.value||0; }));
    const daily=[]; for(let d=new Date((cur.since+86400)*1000);d<=new Date(now*1000);d=api.addDays(d,1)){ const k=api.ymd(d); daily.push({date:k,v:byDay[k]||[0,0]}); }
    M.cache[key]={at:new Date(),prof,tc,tp,daily,posts:(media.data||[]).slice(0,6)};
  }catch(e){
    M.err[key]=e.message==='expirou'?'A conexão com a Meta expirou. Clique em Conectar Instagram.'
      :'Não foi possível carregar o Instagram ('+e.message+').';
  }
  done(key);
}
function siteBody(api){
  if(!D.ga){
    return h('div',{class:'mt-connect esp-setup'},
      h('h2',null,'Ligar o Google Analytics do 1banda.com'),
      h('p',null,'O site 1banda.com ainda não tem a tag do Google Analytics, então não há números para mostrar. Para ligar:'),
      h('ol',{class:'esp-steps'},
        h('li',null,'No Google Analytics (com a mesma conta Google conectada no sistema), crie uma propriedade para o 1banda.com.'),
        h('li',null,'Instale a tag (G-…) no site.'),
        h('li',null,'Cole aqui o ID da propriedade: o número em Administrador → Detalhes da propriedade.')),
      h('div',{class:'esp-inline'},
        h('input',{class:'input',inputmode:'numeric',placeholder:'Ex.: 483598869','aria-label':'ID da propriedade GA4',value:gaDraft,oninput:e=>{ gaDraft=e.target.value; }}),
        h('button',{type:'button',class:'btn btn-primary',onclick:()=>{ const v=gaDraft.replace(/\D/g,''); if(v.length<6){ toast('O ID da propriedade é um número com 9 ou mais dígitos'); return; } gaDraft=''; save({ga:v},'Propriedade salva'); }},'Salvar')));
  }
  if(!api.gaOk()) return h('div',{class:'mt-connect'},h('h2',null,'Google Analytics desconectado'),
    h('p',null,'Conecte o Google Analytics na aba Métricas e volte para cá.'),
    h('a',{class:'btn btn-primary',href:'#metricas'},'Abrir Métricas'));
  const key=mkey(), d=M.cache[key];
  if(M.err[key]) return h('div',null,h('p',{class:'mt-err'},M.err[key]),gaChange());
  if(!d){ if(!M.loading[key]) setTimeout(()=>loadSite(key)); return h('p',{class:'mt-empty big'},'Carregando dados do site…'); }
  const c=d.tot.cur, p=d.tot.prev;
  const chart=api.lineChart(d.daily,sSer,SSER[sSer].name,SSER); requestAnimationFrame(()=>chart._draw());
  return h('div',{class:'esp-mt'},
    !(c.sessions>0)?h('p',{class:'mt-notice'},'Ainda sem visitas registradas neste período. O GA pode levar algumas horas para processar.'):null,
    h('div',{class:'mt-kpis esp-kpis'},
      api.kpi('Usuários',c.activeUsers,p.activeUsers,api.num,'Pessoas que visitaram o site'),
      api.kpi('Novos usuários',c.newUsers,p.newUsers,api.num),
      api.kpi('Sessões',c.sessions,p.sessions,api.num),
      api.kpi('Visualizações',c.screenPageViews,p.screenPageViews,api.num),
      api.kpi('Engajamento',c.engagementRate,p.engagementRate,api.pct),
      api.kpi('Tempo médio',c.averageSessionDuration,p.averageSessionDuration,api.dur)),
    h('section',{class:'mt-panel wide'},
      h('div',{class:'mt-panel-head'},h('h3',{class:'mt-panel-title'},SSER[sSer].name+' por dia'),
        api.tabs(SSER,SSER[sSer].id,id=>{ sSer=SSER.findIndex(s=>s.id===id); rerender(); },'Métrica do gráfico')),chart),
    h('div',{class:'mt-grid'},
      api.barList('De onde vêm as visitas',d.channels,api.num,{share:true,label:l=>api.CHANNEL_PT[l]||l}),
      api.barList('Sites e redes de origem',d.sources,api.num,{share:true,label:l=>api.SRC_PT[l]||l}),
      api.barList('Páginas mais vistas',d.pages,api.num,{label:l=>l==='/'?'Página inicial (/)':l})),
    h('p',{class:'mt-fine'},'Fonte: Google Analytics 4 · propriedade '+D.ga+' · '+api.fmtDay(d.R.cur.startDate)+' a '+api.fmtDay(d.R.cur.endDate)+' · atualizado às '+d.at.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})),
    gaChange());
}
const gaChange=()=>h('button',{type:'button',class:'esp-kb-link',onclick:()=>{ if(confirm('Trocar a propriedade do Google Analytics ligada a este projeto?')){ gaDraft=D.ga; save({ga:''}); } }},'Trocar propriedade do GA');
function igBody(api){
  if(!api.igOk()){
    api.loadFb().catch(()=>{});
    return h('div',{class:'mt-connect'},h('h2',null,'Conectar o Instagram'),
      h('p',null,'Use o mesmo login da Meta da aba Métricas. O @portal1banda já aparece entre as contas liberadas.'),
      h('button',{type:'button',class:'btn btn-primary',onclick:()=>api.igConnect()},'Conectar Instagram'));
  }
  const key=mkey(), d=M.cache[key];
  if(M.err[key]) return h('p',{class:'mt-err'},M.err[key]);
  if(!d){ if(!M.loading[key]) setTimeout(()=>loadIg(key)); return h('p',{class:'mt-empty big'},'Carregando dados do Instagram…'); }
  const c=d.tc, p=d.tp, a=d.prof||{};
  const gained=d.daily.reduce((s,x)=>s+x.v[1],0);
  const chart=api.lineChart(d.daily,iSer,ISER[iSer].name,ISER); requestAnimationFrame(()=>chart._draw());
  return h('div',{class:'esp-mt'},
    h('a',{class:'mt-ig-prof',href:'https://www.instagram.com/'+(a.username||'portal1banda')+'/',target:'_blank',rel:'noopener noreferrer'},
      a.profile_picture_url?h('img',{src:a.profile_picture_url,alt:'',referrerpolicy:'no-referrer'}):null,
      h('span',null,h('strong',null,'@'+(a.username||'portal1banda')),h('small',null,api.num(a.followers_count)+' seguidores · '+api.num(a.media_count)+' posts'))),
    h('div',{class:'mt-kpis esp-kpis'},
      h('div',{class:'mt-kpi'},h('div',{class:'tile-label'},'Seguidores'),h('div',{class:'mt-kpi-val'},api.num(a.followers_count)),
        h('span',{class:'mt-delta '+(gained>0?'up':'flat')},gained>0?'▲ +'+api.num(gained)+' no período':'sem novos no período')),
      api.kpi('Alcance',c.reach,p.reach,api.num,'Contas únicas que viram os conteúdos'),
      api.kpi('Visualizações',c.views,p.views,api.num),
      api.kpi('Contas engajadas',c.accounts_engaged,p.accounts_engaged,api.num),
      api.kpi('Interações',c.total_interactions,p.total_interactions,api.num),
      api.kpi('Cliques no link',c.profile_links_taps,p.profile_links_taps,api.num,'Toques no link do perfil')),
    h('section',{class:'mt-panel wide'},
      h('div',{class:'mt-panel-head'},h('h3',{class:'mt-panel-title'},ISER[iSer].name+' por dia'),
        api.tabs(ISER,ISER[iSer].id,id=>{ iSer=ISER.findIndex(s=>s.id===id); rerender(); },'Métrica do gráfico')),chart),
    h('section',{class:'mt-panel'},
      h('h3',{class:'mt-panel-title'},'Posts mais recentes'),
      d.posts.length?h('ol',{class:'mt-posts esp-posts'},d.posts.map(m=>{
        const img=m.media_type==='VIDEO'?m.thumbnail_url:(m.media_url||m.thumbnail_url);
        const kind=m.media_product_type==='REELS'?'Reels':m.media_type==='CAROUSEL_ALBUM'?'Carrossel':m.media_type==='VIDEO'?'Vídeo':'Foto';
        return h('li',null,h('a',{href:m.permalink,target:'_blank',rel:'noopener noreferrer',class:'mt-post'},
          h('div',{class:'mt-post-img'},img?h('img',{src:img,alt:'',loading:'lazy',referrerpolicy:'no-referrer'}):null,h('span',{class:'mt-post-kind'},kind)),
          h('div',{class:'mt-post-body'},h('p',{class:'mt-post-cap'},(m.caption||'Sem legenda').split('\n')[0]),
            h('div',{class:'mt-post-meta'},new Date(m.timestamp).toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit'})+' · '+api.num(m.like_count)+' curtidas · '+api.num(m.comments_count)+' coment.'))));
      })):h('p',{class:'mt-empty'},'Nenhum post publicado ainda.')),
    h('p',{class:'mt-fine'},'Fonte: Instagram (Meta) · @'+(a.username||'portal1banda')+' · atualizado às '+d.at.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})));
}
/* Facebook: Página 1banda, com o token da Página (vem do mesmo login da Meta). */
async function fbPage(api){
  const r=await api.graph('me/accounts',{fields:'id,name,access_token,followers_count,fan_count,link,picture{url}',limit:100});
  const pg=(r.data||[]).find(p=>p.id===D.fb);
  if(!pg) throw new Error('sem-pagina');
  return pg;
}
async function pgGet(pg,path,params){
  const q=new URLSearchParams({...(params||{}),access_token:pg.access_token});
  const j=await fetch('https://graph.facebook.com/v22.0/'+path+'?'+q).then(r=>r.json()).catch(()=>({}));
  if(j.error){ const e=new Error(j.error.message||'graph'); e.code=j.error.code; throw e; }
  return j;
}
const FB_M=['page_media_view','page_total_media_view_unique','page_post_engagements','page_views_total','page_daily_follows_unique'];
async function loadFbPage(key){
  const api=MT(); M.loading[key]=true; M.err[key]=''; rerender();
  try{
    const pg=await fbPage(api);
    const days=+ui.period, now=Math.floor(Date.now()/1000);
    const cur={since:now-days*86400,until:now}, prev={since:now-2*days*86400,until:now-days*86400};
    const get=async R=>{ const out={}; const res=await Promise.allSettled(FB_M.map(m=>pgGet(pg,pg.id+'/insights',{metric:m,period:'day',...R})));
      res.forEach((x,i)=>{ out[FB_M[i]]=x.status==='fulfilled'?((x.value.data||[])[0]||{}).values||[]:[]; }); return out; };
    const [c,p,posts]=await Promise.all([get(cur),get(prev),
      // Reações e comentários pedem uma permissão a mais da Meta; sem ela, mostra os posts sem esses números.
      pgGet(pg,pg.id+'/posts',{fields:'id,message,created_time,permalink_url,full_picture,shares,reactions.summary(true).limit(0),comments.summary(true).limit(0)',limit:6})
        .catch(()=>pgGet(pg,pg.id+'/posts',{fields:'id,message,created_time,permalink_url,full_picture,shares',limit:6})).catch(()=>({data:[]}))]);
    const sum=v=>v.reduce((s,x)=>s+(+x.value||0),0);
    const tot=o=>({views:sum(o.page_media_view),reach:sum(o.page_total_media_view_unique),eng:sum(o.page_post_engagements),visits:sum(o.page_views_total),follows:sum(o.page_daily_follows_unique)});
    const byDay={};
    [['page_media_view',0],['page_total_media_view_unique',1]].forEach(([m,k])=>c[m].forEach(v=>{ const d=api.ymd(new Date(Date.parse(v.end_time)-12*3600e3)); (byDay[d]=byDay[d]||[0,0])[k]=+v.value||0; }));
    const daily=[]; for(let d=new Date((cur.since+86400)*1000);d<=new Date(now*1000);d=api.addDays(d,1)){ const k=api.ymd(d); daily.push({date:k,v:byDay[k]||[0,0]}); }
    M.cache[key]={at:new Date(),pg:{name:pg.name,link:pg.link,pic:pg.picture&&pg.picture.data&&pg.picture.data.url,followers:pg.followers_count,fans:pg.fan_count},tc:tot(c),tp:tot(p),daily,posts:posts.data||[]};
  }catch(e){
    M.err[key]=e.message==='expirou'?'A conexão com a Meta expirou. Clique em Conectar.'
      :e.message==='sem-pagina'?'A Página 1banda não apareceu entre as Páginas liberadas na conexão da Meta. Reconecte a Meta (aba Métricas → Instagram → Desconectar e Conectar) e deixe a Página 1banda marcada.'
      :'Não foi possível carregar o Facebook ('+e.message+').';
  }
  done(key);
}
function fbBody(api){
  if(!api.igOk()){
    api.loadFb().catch(()=>{});
    return h('div',{class:'mt-connect'},h('h2',null,'Conectar o Facebook'),
      h('p',null,'Usa o mesmo login da Meta do Instagram.'),
      h('button',{type:'button',class:'btn btn-primary',onclick:()=>api.igConnect()},'Conectar'));
  }
  const key=mkey(), d=M.cache[key];
  if(M.err[key]) return h('p',{class:'mt-err'},M.err[key]);
  if(!d){ if(!M.loading[key]) setTimeout(()=>loadFbPage(key)); return h('p',{class:'mt-empty big'},'Carregando dados do Facebook…'); }
  const c=d.tc, p=d.tp, a=d.pg;
  const chart=api.lineChart(d.daily,fSer,FSER[fSer].name,FSER); requestAnimationFrame(()=>chart._draw());
  const n=x=>(x&&x.summary&&x.summary.total_count)||0;
  return h('div',{class:'esp-mt'},
    h('a',{class:'mt-ig-prof',href:a.link||'https://www.facebook.com/'+D.fb,target:'_blank',rel:'noopener noreferrer'},
      a.pic?h('img',{src:a.pic,alt:'',referrerpolicy:'no-referrer'}):null,
      h('span',null,h('strong',null,a.name||'1banda'),h('small',null,api.num(a.followers)+' seguidores · '+api.num(a.fans)+' curtidas na Página'))),
    h('div',{class:'mt-kpis esp-kpis'},
      h('div',{class:'mt-kpi'},h('div',{class:'tile-label'},'Seguidores'),h('div',{class:'mt-kpi-val'},api.num(a.followers)),
        h('span',{class:'mt-delta '+(c.follows>0?'up':'flat')},c.follows>0?'▲ +'+api.num(c.follows)+' no período':'sem novos no período')),
      api.kpi('Visualizações',c.views,p.views,api.num,'Vezes que os conteúdos da Página foram vistos'),
      api.kpi('Alcance',c.reach,p.reach,api.num,'Pessoas que viram os conteúdos'),
      api.kpi('Engajamento',c.eng,p.eng,api.num,'Reações, comentários, compartilhamentos e cliques nos posts'),
      api.kpi('Visitas à Página',c.visits,p.visits,api.num),
      api.kpi('Novos seguidores',c.follows,p.follows,api.num)),
    h('section',{class:'mt-panel wide'},
      h('div',{class:'mt-panel-head'},h('h3',{class:'mt-panel-title'},FSER[fSer].name+' por dia'),
        api.tabs(FSER,FSER[fSer].id,id=>{ fSer=FSER.findIndex(s=>s.id===id); rerender(); },'Métrica do gráfico')),chart),
    h('section',{class:'mt-panel'},
      h('h3',{class:'mt-panel-title'},'Posts mais recentes'),
      d.posts.length?h('ol',{class:'mt-posts esp-posts'},d.posts.map(m=>h('li',null,h('a',{href:m.permalink_url,target:'_blank',rel:'noopener noreferrer',class:'mt-post'},
        h('div',{class:'mt-post-img'},m.full_picture?h('img',{src:m.full_picture,alt:'',loading:'lazy',referrerpolicy:'no-referrer'}):null),
        h('div',{class:'mt-post-body'},h('p',{class:'mt-post-cap'},(m.message||'Sem texto').split('\n')[0]),
          h('div',{class:'mt-post-meta'},new Date(m.created_time).toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit'})+(m.reactions?' · '+api.num(n(m.reactions))+' reações · '+api.num(n(m.comments))+' coment.':'')+' · '+api.num(m.shares&&m.shares.count)+' compart.'))))))
        :h('p',{class:'mt-empty'},'Nenhum post publicado ainda.')),
    h('p',{class:'mt-fine'},'Fonte: Facebook (Meta) · Página '+(a.name||'1banda')+' · atualizado às '+d.at.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})));
}
const SOON={
  pin:{t:'Pinterest',url:'https://br.pinterest.com/portal1banda/',what:['Seguidores e pins','Impressões, salvamentos e cliques por dia','Pins com melhor desempenho'],
    how:'O Pinterest só libera esses dados para um app cadastrado no Pinterest Developers, que passa por aprovação. Falta criar esse app e autorizar com a conta do 1banda.'}
};
/* YouTube: login do Google com a conta dona do canal (pela ponte da Cloudflare), acesso salvo neste navegador
   e renovado sozinho, como o do Google Analytics. */
const BRIDGE=window.LI_PROXY||'https://remind-linkedin.polished-shape-15df.workers.dev';
const YKEY='remind-yt-token';
let yt=null, ytErr='', ytRefreshing=null;
try{ yt=JSON.parse(localStorage.getItem(YKEY)||'null'); }catch(e){}
const ytOk=()=>!!yt&&(!!yt.rt||yt.exp>Date.now()+30000);
const ytStore=()=>{ try{ yt?localStorage.setItem(YKEY,JSON.stringify(yt)):localStorage.removeItem(YKEY); }catch(e){} };
function ytConnect(){ location.href=BRIDGE+'/google/login?kind=yt&return='+encodeURIComponent(location.origin+location.pathname); }
function ytDisconnect(){ yt=null; ytStore(); Object.keys(M.cache).forEach(k=>{ if(k.startsWith('yt|')) delete M.cache[k]; }); rerender(); }
function ytFromRoute(v,sub){
  if(sub&&/^(yt|tt)(_err)?%3D/i.test(sub)){ try{ sub=decodeURIComponent(sub); }catch(e){} }
  if(v==='metricas'&&sub&&/^tt(_err)?=/.test(sub)){ ttFromRoute(sub); return; }
  if(v!=='metricas'||!sub||!/^yt(_err)?=/.test(sub)) return;
  const q=new URLSearchParams(sub);
  if(q.get('yt')){ yt={access:q.get('yt'),exp:Date.now()+(+q.get('yexp')||3600)*1000,rt:q.get('yrt')||''}; ytErr=''; ytStore(); }
  else ytErr=q.get('yt_err')||'Login não concluído.';
  ui.mtab='yt'; saveUi();
  location.replace(location.pathname+'#projetos/'+ID);   // troca o endereço com o token sem deixar no histórico
}
A.onRoute.push(ytFromRoute);
async function ytFresh(){
  if(yt&&yt.exp>Date.now()+60000) return true;
  if(!yt||!yt.rt) return false;
  if(!ytRefreshing) ytRefreshing=(async()=>{
    try{
      const r=await fetch(BRIDGE+'/google/refresh',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({rt:yt.rt})});
      const j=await r.json().catch(()=>({}));
      if(!j.access_token){ if(r.status===401){ yt=null; ytStore(); } return false; }
      yt={...yt,access:j.access_token,exp:Date.now()+(+j.expires_in||3600)*1000}; ytStore(); return true;
    }catch(e){ return false; } finally{ ytRefreshing=null; }
  })();
  return ytRefreshing;
}
async function ytGet(base,path,params){
  if(!(await ytFresh())) throw new Error('expirou');
  const r=await fetch(base+path+'?'+new URLSearchParams(params),{headers:{Authorization:'Bearer '+yt.access}});
  const j=await r.json().catch(()=>({}));
  if(r.status===401){ yt.exp=0; ytStore(); throw new Error('expirou'); }
  if(j.error) throw new Error((j.error.message||'api').replace(/<[^>]+>/g,''));
  return j;
}
const YD='https://www.googleapis.com/youtube/v3/', YA='https://youtubeanalytics.googleapis.com/v2/';
const YSER=[{id:'views',name:'Visualizações'},{id:'minutes',name:'Minutos assistidos'},{id:'subs',name:'Novos inscritos'}];
let ySer=0;
async function loadYt(key){
  const api=MT(); M.loading[key]=true; M.err[key]=''; rerender();
  try{
    const ch=await ytGet(YD,'channels',{part:'snippet,statistics',mine:'true'});
    const c=(ch.items||[])[0]; if(!c) throw new Error('sem-canal');
    const R=api.ranges(ui.period);
    const MET='views,estimatedMinutesWatched,subscribersGained,subscribersLost,likes,comments,shares';
    const rep=(R2,extra)=>ytGet(YA,'reports',{ids:'channel==MINE',startDate:R2.startDate,endDate:R2.endDate,metrics:MET,...(extra||{})});
    const [tc,tp,day,top]=await Promise.all([rep(R.cur),rep(R.prev),rep(R.cur,{dimensions:'day',sort:'day'}),
      ytGet(YA,'reports',{ids:'channel==MINE',startDate:R.cur.startDate,endDate:R.cur.endDate,metrics:'views,estimatedMinutesWatched,likes',dimensions:'video',sort:'-views',maxResults:'6'}).catch(()=>({rows:[]}))]);
    const tot=x=>{ const r=(x.rows||[])[0]||[]; return {views:r[0]||0,minutes:r[1]||0,subs:(r[2]||0)-(r[3]||0),gained:r[2]||0,likes:r[4]||0,comments:r[5]||0,shares:r[6]||0}; };
    const byDay={}; (day.rows||[]).forEach(r=>{ byDay[r[0]]=[r[1]||0,r[2]||0,r[3]||0]; });
    const daily=[]; for(let d=new Date(R.cur.startDate+'T00:00');api.ymd(d)<=R.cur.endDate;d=api.addDays(d,1)){ const k=api.ymd(d); daily.push({date:k,v:byDay[k]||[0,0,0]}); }
    let vids=[];
    const ids=(top.rows||[]).map(r=>r[0]);
    if(ids.length){ const v=await ytGet(YD,'videos',{part:'snippet',id:ids.join(',')}).catch(()=>({items:[]}));
      const meta={}; (v.items||[]).forEach(x=>{ meta[x.id]=x.snippet; });
      vids=top.rows.map(r=>({id:r[0],views:r[1],minutes:r[2],likes:r[3],title:(meta[r[0]]||{}).title||r[0],thumb:(((meta[r[0]]||{}).thumbnails||{}).medium||{}).url})); }
    M.cache[key]={at:new Date(),R,ch:{id:c.id,title:c.snippet.title,handle:c.snippet.customUrl,thumb:((c.snippet.thumbnails||{}).default||{}).url,subs:+c.statistics.subscriberCount||0,hidden:c.statistics.hiddenSubscriberCount,views:+c.statistics.viewCount||0,videos:+c.statistics.videoCount||0},
      tc:tot(tc),tp:tot(tp),daily,vids};
  }catch(e){
    M.err[key]=e.message==='expirou'?'':e.message==='sem-canal'?'Essa conta Google não tem canal do YouTube. Desconecte e entre com a conta dona do @portal1banda (ou escolha o canal certo na tela do Google).'
      :'Não foi possível carregar o YouTube ('+e.message+').';
  }
  done(key);
}
function ytBody(api){
  if(!ytOk()) return h('div',{class:'mt-connect'},
    h('h2',null,'Conectar o YouTube'),
    h('p',null,'Entre com a conta Google dona do canal @portal1banda e autorize a leitura. A conexão fica salva neste navegador e se renova sozinha.'),
    ytErr?h('p',{class:'mt-err'},ytErr):null,
    h('button',{type:'button',class:'btn btn-primary',onclick:ytConnect},'Conectar YouTube'),
    h('p',{class:'mt-fine'},'Se aparecer "O Google não verificou este app", clique em Avançado → Acessar. É o sistema da REMIND pedindo só leitura. Se o canal for de uma conta de marca, escolha o canal 1banda na tela do Google.'));
  const key=mkey(), d=M.cache[key];
  const disc=h('button',{type:'button',class:'esp-kb-link',onclick:ytDisconnect},'Desconectar YouTube');
  if(M.err[key]) return h('div',null,h('p',{class:'mt-err'},M.err[key]),disc);
  if(!d){ if(!M.loading[key]) setTimeout(()=>loadYt(key)); return h('p',{class:'mt-empty big'},'Carregando dados do YouTube…'); }
  const c=d.tc, p=d.tp, a=d.ch;
  const ser=YSER.map((s,i)=>({...s}));
  const chart=api.lineChart(d.daily,ySer,ser[ySer].name,ser); requestAnimationFrame(()=>chart._draw());
  return h('div',{class:'esp-mt'},
    h('a',{class:'mt-ig-prof',href:'https://www.youtube.com/'+(a.handle||'channel/'+a.id),target:'_blank',rel:'noopener noreferrer'},
      a.thumb?h('img',{src:a.thumb,alt:'',referrerpolicy:'no-referrer'}):null,
      h('span',null,h('strong',null,a.title),h('small',null,(a.hidden?'inscritos ocultos':api.num(a.subs)+' inscritos')+' · '+api.num(a.videos)+' vídeos · '+api.num(a.views)+' visualizações no total'))),
    h('div',{class:'mt-kpis esp-kpis'},
      h('div',{class:'mt-kpi'},h('div',{class:'tile-label'},'Inscritos'),h('div',{class:'mt-kpi-val'},a.hidden?'—':api.num(a.subs)),
        h('span',{class:'mt-delta '+(c.subs>0?'up':c.subs<0?'down':'flat')},c.subs?(c.subs>0?'▲ +':'▼ ')+api.num(c.subs)+' no período':'sem mudança no período')),
      api.kpi('Visualizações',c.views,p.views,api.num),
      api.kpi('Minutos assistidos',c.minutes,p.minutes,api.num,'Tempo total assistido'),
      api.kpi('Curtidas',c.likes,p.likes,api.num),
      api.kpi('Comentários',c.comments,p.comments,api.num),
      api.kpi('Compartilhamentos',c.shares,p.shares,api.num)),
    h('section',{class:'mt-panel wide'},
      h('div',{class:'mt-panel-head'},h('h3',{class:'mt-panel-title'},ser[ySer].name+' por dia'),
        api.tabs(ser,ser[ySer].id,id=>{ ySer=ser.findIndex(s=>s.id===id); rerender(); },'Métrica do gráfico')),chart),
    h('section',{class:'mt-panel'},
      h('h3',{class:'mt-panel-title'},'Vídeos mais vistos no período'),
      d.vids.length?h('ol',{class:'mt-posts esp-posts'},d.vids.map(v=>h('li',null,h('a',{href:'https://www.youtube.com/watch?v='+encodeURIComponent(v.id),target:'_blank',rel:'noopener noreferrer',class:'mt-post'},
        h('div',{class:'mt-post-img'},v.thumb?h('img',{src:v.thumb,alt:'',loading:'lazy',referrerpolicy:'no-referrer'}):null),
        h('div',{class:'mt-post-body'},h('p',{class:'mt-post-cap'},v.title),
          h('div',{class:'mt-post-meta'},api.num(v.views)+' visualizações · '+api.num(v.minutes)+' min assistidos · '+api.num(v.likes)+' curtidas'))))))
        :h('p',{class:'mt-empty'},'Nenhuma visualização de vídeo no período.')),
    h('p',{class:'mt-fine'},'Fonte: YouTube Analytics · os números do YouTube chegam com 2 a 3 dias de atraso · atualizado às '+d.at.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})),
    disc);
}
/* TikTok (Login Kit, app "REMIND Gestão" em sandbox): tudo passa pela ponte, porque a API não aceita o navegador.
   A API não tem série diária; o sistema guarda os seguidores uma vez por dia (ttHist) para mostrar a evolução. */
const TKEY='remind-tt-token';
let tt=null, ttErr='', ttRefreshing=null;
try{ tt=JSON.parse(localStorage.getItem(TKEY)||'null'); }catch(e){}
const ttOk=()=>!!tt&&(!!tt.rt||tt.exp>Date.now()+30000);
const ttStore=()=>{ try{ tt?localStorage.setItem(TKEY,JSON.stringify(tt)):localStorage.removeItem(TKEY); }catch(e){} };
function ttConnect(){ location.href=BRIDGE+'/tiktok/login?return='+encodeURIComponent(location.origin+location.pathname); }
function ttDisconnect(){ tt=null; ttStore(); Object.keys(M.cache).forEach(k=>{ if(k.startsWith('tt|')) delete M.cache[k]; }); rerender(); }
function ttFromRoute(sub){
  const q=new URLSearchParams(sub);
  if(q.get('tt')){ tt={access:q.get('tt'),exp:Date.now()+(+q.get('texp')||86400)*1000,rt:q.get('trt')||''}; ttErr=''; ttStore(); }
  else ttErr=q.get('tt_err')||'Login não concluído.';
  ui.mtab='tt'; saveUi();
  location.replace(location.pathname+'#projetos/'+ID);
}
async function ttFresh(){
  if(tt&&tt.exp>Date.now()+60000) return true;
  if(!tt||!tt.rt) return false;
  if(!ttRefreshing) ttRefreshing=(async()=>{
    try{
      const r=await fetch(BRIDGE+'/tiktok/refresh',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({rt:tt.rt})});
      const j=await r.json().catch(()=>({}));
      if(!j.access_token){ if(r.status===401){ tt=null; ttStore(); } return false; }
      tt={...tt,access:j.access_token,exp:Date.now()+(+j.expires_in||86400)*1000,rt:j.rt||tt.rt}; ttStore(); return true;
    }catch(e){ return false; } finally{ ttRefreshing=null; }
  })();
  return ttRefreshing;
}
async function ttApi(path,fields,body){
  if(!(await ttFresh())) throw new Error('expirou');
  const r=await fetch(BRIDGE+'/tiktok/api/'+path+'?fields='+fields,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+tt.access,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});
  const j=await r.json().catch(()=>({}));
  if(r.status===401||(j.error&&j.error.code==='access_token_invalid')){ tt.exp=0; ttStore(); throw new Error('expirou'); }
  if(j.error&&j.error.code&&j.error.code!=='ok') throw new Error(j.error.message||j.error.code);
  return j.data||{};
}
async function loadTt(key){
  const api=MT(); M.loading[key]=true; M.err[key]=''; rerender();
  try{
    const [u,v]=await Promise.all([
      ttApi('user/info/','open_id,avatar_url,display_name,username,follower_count,following_count,likes_count,video_count,profile_deep_link'),
      ttApi('video/list/','id,title,video_description,cover_image_url,share_url,create_time,view_count,like_count,comment_count,share_count',{max_count:20}).catch(()=>({videos:[]}))]);
    const user=u.user||{}, vids=v.videos||[];
    // Histórico de seguidores: um registro por dia, salvo no projeto.
    const today=V.todayStr(), hist={...(D.ttHist||{})};
    if(user.follower_count!=null&&hist[today]!==user.follower_count){ hist[today]=user.follower_count; save({ttHist:hist}); }
    const days=+ui.period, since=Date.now()/1000-days*86400, psince=since-days*86400;
    const sum=(list,k)=>list.reduce((s,x)=>s+(+x[k]||0),0);
    const cur=vids.filter(x=>x.create_time>=since), prev=vids.filter(x=>x.create_time>=psince&&x.create_time<since);
    const daily=[]; let last=null;
    const R=api.ranges(ui.period);
    const keys=Object.keys(hist).sort(); const before=keys.filter(k=>k<R.cur.startDate).pop(); if(before) last=hist[before];
    for(let d=new Date(R.cur.startDate+'T00:00');api.ymd(d)<=R.cur.endDate;d=api.addDays(d,1)){ const k=api.ymd(d); if(hist[k]!=null) last=hist[k]; daily.push({date:k,v:[last==null?0:last]}); }
    M.cache[key]={at:new Date(),user,vids,daily,histDays:keys.length,
      tc:{n:cur.length,views:sum(cur,'view_count'),likes:sum(cur,'like_count'),comments:sum(cur,'comment_count'),shares:sum(cur,'share_count')},
      tp:{n:prev.length,views:sum(prev,'view_count'),likes:sum(prev,'like_count'),comments:sum(prev,'comment_count'),shares:sum(prev,'share_count')}};
  }catch(e){
    M.err[key]=e.message==='expirou'?'':'Não foi possível carregar o TikTok ('+e.message+').';
  }
  done(key);
}
function ttBody(api){
  if(!ttOk()) return h('div',{class:'mt-connect'},
    h('h2',null,'Conectar o TikTok'),
    h('p',null,'Entre com a conta @portal1banda e autorize a leitura do perfil e dos vídeos. A conexão fica salva neste navegador e se renova sozinha.'),
    ttErr?h('p',{class:'mt-err'},ttErr):null,
    h('button',{type:'button',class:'btn btn-primary',onclick:ttConnect},'Conectar TikTok'),
    h('p',{class:'mt-fine'},'O app "REMIND Gestão" está em modo de teste no TikTok: a conta precisa estar cadastrada como usuária de teste do app.'));
  const key=mkey(), d=M.cache[key];
  const disc=h('button',{type:'button',class:'esp-kb-link',onclick:ttDisconnect},'Desconectar TikTok');
  if(M.err[key]) return h('div',null,h('p',{class:'mt-err'},M.err[key]),disc);
  if(!d){ if(!M.loading[key]) setTimeout(()=>loadTt(key)); return h('p',{class:'mt-empty big'},'Carregando dados do TikTok…'); }
  const u=d.user, c=d.tc, p=d.tp;
  const ser=[{id:'f',name:'Seguidores'}];
  const chart=api.lineChart(d.daily,0,'Seguidores',ser); requestAnimationFrame(()=>chart._draw());
  return h('div',{class:'esp-mt'},
    h('a',{class:'mt-ig-prof',href:u.profile_deep_link||('https://www.tiktok.com/@'+(u.username||'portal1banda')),target:'_blank',rel:'noopener noreferrer'},
      u.avatar_url?h('img',{src:u.avatar_url,alt:'',referrerpolicy:'no-referrer'}):null,
      h('span',null,h('strong',null,'@'+(u.username||u.display_name||'portal1banda')),h('small',null,api.num(u.follower_count)+' seguidores · '+api.num(u.video_count)+' vídeos · '+api.num(u.likes_count)+' curtidas no total'))),
    h('div',{class:'mt-kpis esp-kpis'},
      h('div',{class:'mt-kpi'},h('div',{class:'tile-label'},'Seguidores'),h('div',{class:'mt-kpi-val'},api.num(u.follower_count)),h('span',{class:'mt-delta flat'},'seguindo '+api.num(u.following_count))),
      h('div',{class:'mt-kpi'},h('div',{class:'tile-label'},'Curtidas no perfil'),h('div',{class:'mt-kpi-val'},api.num(u.likes_count)),h('span',{class:'mt-delta flat'},'total da conta')),
      api.kpi('Vídeos no período',c.n,p.n,api.num,'Vídeos publicados no período'),
      api.kpi('Visualizações',c.views,p.views,api.num,'Somadas dos vídeos publicados no período'),
      api.kpi('Curtidas',c.likes,p.likes,api.num,'Dos vídeos publicados no período'),
      api.kpi('Comentários + compart.',c.comments+c.shares,p.comments+p.shares,api.num)),
    h('section',{class:'mt-panel wide'},
      h('div',{class:'mt-panel-head'},h('h3',{class:'mt-panel-title'},'Seguidores por dia')),chart,
      d.histDays<2?h('p',{class:'mt-fine'},'O TikTok não informa o histórico: o sistema começou a registrar os seguidores hoje e a linha se forma a cada dia que a aba for aberta.'):null),
    h('section',{class:'mt-panel'},
      h('h3',{class:'mt-panel-title'},'Vídeos mais recentes'),
      d.vids.length?h('ol',{class:'mt-posts esp-posts'},d.vids.slice(0,6).map(x=>h('li',null,h('a',{href:x.share_url,target:'_blank',rel:'noopener noreferrer',class:'mt-post'},
        h('div',{class:'mt-post-img'},x.cover_image_url?h('img',{src:x.cover_image_url,alt:'',loading:'lazy',referrerpolicy:'no-referrer'}):null),
        h('div',{class:'mt-post-body'},h('p',{class:'mt-post-cap'},(x.title||x.video_description||'Sem legenda').split('\n')[0]),
          h('div',{class:'mt-post-meta'},new Date(x.create_time*1000).toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit'})+' · '+api.num(x.view_count)+' visualizações · '+api.num(x.like_count)+' curtidas · '+api.num(x.comment_count)+' coment.'))))))
        :h('p',{class:'mt-empty'},'Nenhum vídeo publicado ainda.')),
    h('p',{class:'mt-fine'},'Fonte: TikTok · atualizado às '+d.at.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})),
    disc);
}
function soonBody(id){
  const s=SOON[id]; if(!s) return null;
  return h('div',{class:'mt-connect'},
    h('h2',null,s.t),h('p',{class:'mt-badge'},'Ainda não conectado'),
    h('p',null,'O que vai aparecer aqui:'),
    h('ul',{class:'esp-steps'},s.what.map(w=>h('li',null,w))),
    h('p',{class:'mt-fine'},s.how),
    s.url?h('a',{class:'btn btn-sm',href:s.url,target:'_blank',rel:'noopener noreferrer'},'Abrir o perfil'):null);
}
function metrics(){
  const api=MT();
  const key=mkey();
  const bar=h('div',{class:'mt-bar-top'},
    h('div',{class:'filter',role:'group','aria-label':'Fonte'},MTABS.map(t=>h('button',{type:'button','aria-pressed':String(ui.mtab===t.id),onclick:()=>{ ui.mtab=t.id; saveUi(); rerender(); }},t.name))),
    h('div',{class:'filter',role:'group','aria-label':'Período'},MPER.map(t=>h('button',{type:'button','aria-pressed':String(ui.period===t.id),onclick:()=>{ ui.period=t.id; saveUi(); rerender(); }},t.name))),
    h('span',{class:'spacer'}),
    api?h('button',{type:'button',class:'btn btn-sm',disabled:!!M.loading[key],onclick:()=>{ delete M.cache[key]; delete M.err[key]; rerender(); }},M.loading[key]?'Atualizando…':'Atualizar'):null);
  return h('section',{class:'pj-group'},
    h('div',{class:'pj-group-head'},h('h3',null,'Métricas')),
    bar,
    !api?h('p',{class:'mt-err'},'O módulo de Métricas não carregou. Atualize a página.')
      :ui.mtab==='site'?siteBody(api):ui.mtab==='ig'?igBody(api):ui.mtab==='fb'?fbBody(api):ui.mtab==='yt'?ytBody(api):ui.mtab==='tt'?ttBody(api):soonBody(ui.mtab));
}
window.addEventListener('mt-meta',()=>{ if(isOpen()) rerender(); });
let rsT=null;
window.addEventListener('resize',()=>{ if(!isOpen()) return; clearTimeout(rsT); rsT=setTimeout(()=>document.querySelectorAll('#pj-root .mt-chart').forEach(c=>c._draw&&c._draw()),150); });

/* ---------- tabelas editáveis ---------- */
function tableHead(title,count,editing,onEdit){
  return h('div',{class:'pj-group-head'},h('h3',null,title),count!=null?h('span',{class:'pj-kick-count'},count):null,
    editing?null:h('button',{type:'button',class:'btn-mini',onclick:onEdit},'Editar'));
}
function edActions(onCancel,onSave,addLabel,onAdd){
  return h('div',{class:'esp-ed-foot'},
    h('button',{type:'button',class:'btn-mini',onclick:onAdd},'+ '+addLabel),
    h('span',{class:'spacer'}),
    h('button',{type:'button',class:'btn btn-sm',onclick:onCancel},'Cancelar'),
    h('button',{type:'button',class:'btn btn-sm btn-primary',onclick:onSave},'Salvar'));
}
const field=(row,k,attrs)=>h('input',{class:'input',value:row[k]||'',...attrs,oninput:e=>{ row[k]=e.target.value; }});

function redes(){
  const list=D.redes||[];
  if(edRedes){
    const rows=edRedes;
    return h('section',{class:'pj-group'},tableHead('Redes sociais',null,true),
      h('div',{class:'esp-card-box'},
        h('div',{class:'esp-tbl esp-redes ed'},
          h('div',{class:'esp-tr th'},h('span',null,'Rede'),h('span',null,'Perfil'),h('span',null,'Link'),h('span',null,'')),
          rows.map((r,i)=>h('div',{class:'esp-tr'},
            field(r,'rede',{'aria-label':'Rede',placeholder:'Instagram'}),
            field(r,'perfil',{'aria-label':'Perfil',placeholder:'@usuario'}),
            field(r,'url',{'aria-label':'Link',placeholder:'https://…',inputmode:'url'}),
            ib(I.x,'Remover linha',()=>{ rows.splice(i,1); rerender(); },'danger')))),
        edActions(()=>{ edRedes=null; rerender(); },()=>{
          const clean=rows.map(r=>({id:r.id||rid(),rede:(r.rede||'').trim(),perfil:(r.perfil||'').trim(),url:(r.url||'').trim()})).filter(r=>r.rede||r.perfil||r.url);
          if(clean.some(r=>r.url&&!safeUrl(r.url))){ toast('Algum link não é um endereço válido'); return; }
          edRedes=null; save({redes:clean},'Redes salvas');
        },'Adicionar rede',()=>{ rows.push({id:rid(),rede:'',perfil:'',url:''}); rerender(); })));
  }
  return h('section',{class:'pj-group'},tableHead('Redes sociais',list.length||null,false,()=>{ edRedes=list.map(r=>({...r})); rerender(); }),
    h('div',{class:'esp-card-box'},
      list.length?h('div',{class:'esp-tbl esp-redes'},
        h('div',{class:'esp-tr th'},h('span',null,'Rede'),h('span',null,'Perfil'),h('span',null,'Link'),h('span',null,'')),
        list.map(r=>{ const u=safeUrl(r.url);
          return h('div',{class:'esp-tr'},h('strong',null,r.rede||'—'),h('span',null,r.perfil||'—'),
            u?h('a',{href:u,target:'_blank',rel:'noopener noreferrer',class:'esp-url'},u.replace(/^https?:\/\/(www\.)?/,'').replace(/\/$/,'')):h('span',{class:'esp-faint'},'—'),
            h('span',{class:'esp-row-act'},u?ib(I.copy,'Copiar link',()=>copy(u,'Link')):null,u?h('a',{class:'esp-ib',href:u,target:'_blank',rel:'noopener noreferrer','aria-label':'Abrir '+(r.rede||'link'),title:'Abrir',html:I.ext}):null)); }))
      :h('p',{class:'mt-empty'},'Nenhuma rede cadastrada.')));
}

function ferramentas(){
  const list=D.ferramentas||[];
  const mensal=list.reduce((s,t)=>s+(t.cobranca==='anual'?(+t.valor||0)/12:t.cobranca==='unico'?0:(+t.valor||0)),0);
  if(edTools){
    const rows=edTools;
    return h('section',{class:'pj-group'},tableHead('Ferramentas',null,true),
      h('div',{class:'esp-card-box'},
        h('div',{class:'esp-tbl esp-tools ed'},
          h('div',{class:'esp-tr th'},h('span',null,'Ferramenta'),h('span',null,'Link'),h('span',null,'Valor (R$)'),h('span',null,'Cobrança'),h('span',null,'Login'),h('span',null,'Senha'),h('span',null,'')),
          rows.map((r,i)=>h('div',{class:'esp-tr'},
            field(r,'nome',{'aria-label':'Ferramenta',placeholder:'Ex.: Hostinger'}),
            field(r,'url',{'aria-label':'Link da ferramenta',placeholder:'https://…',inputmode:'url'}),
            field(r,'valorTxt',{'aria-label':'Valor',placeholder:'0,00',inputmode:'decimal'}),
            h('select',{class:'input','aria-label':'Cobrança',onchange:e=>{ r.cobranca=e.target.value; }},
              COBR.map(c=>h('option',{value:c.id,selected:(r.cobranca||'mensal')===c.id?'selected':null},c.name))),
            field(r,'login',{'aria-label':'Login',placeholder:'e-mail ou usuário',autocomplete:'off',spellcheck:'false'}),
            field(r,'senha',{'aria-label':'Senha',type:'password',autocomplete:'new-password',spellcheck:'false'}),
            ib(I.x,'Remover ferramenta',()=>{ rows.splice(i,1); rerender(); },'danger')))),
        h('p',{class:'mt-fine'},'As senhas ficam salvas no banco do sistema, que só Danilo e Vick acessam.'),
        edActions(()=>{ edTools=null; rerender(); },()=>{
          const clean=rows.map(r=>({id:r.id||rid(),nome:(r.nome||'').trim(),url:(r.url||'').trim(),valor:parseMoney(r.valorTxt),cobranca:r.cobranca||'mensal',login:(r.login||'').trim(),senha:r.senha||''})).filter(r=>r.nome||r.login||r.senha);
          if(clean.some(r=>!r.nome)){ toast('Dê um nome para cada ferramenta'); return; }
          if(clean.some(r=>r.url&&!safeUrl(r.url))){ toast('Algum link não é um endereço válido'); return; }
          edTools=null; save({ferramentas:clean},'Ferramentas salvas');
        },'Adicionar ferramenta',()=>{ rows.push({id:rid(),nome:'',url:'',valorTxt:'',cobranca:'mensal',login:'',senha:''}); rerender(); })));
  }
  const cobrL=id=>(COBR.find(c=>c.id===id)||COBR[0]).name.toLowerCase();
  return h('section',{class:'pj-group'},
    tableHead('Ferramentas',list.length?'≈ '+money(mensal)+'/mês':null,false,()=>{ edTools=list.map(t=>({...t,valorTxt:t.valor?String(t.valor).replace('.',','):''})); rerender(); }),
    h('div',{class:'esp-card-box'},
      list.length?h('div',{class:'esp-tbl esp-tools'},
        h('div',{class:'esp-tr th'},h('span',null,'Ferramenta'),h('span',null,'Valor'),h('span',null,'Login'),h('span',null,'Senha')),
        list.map(t=>{ const u=safeUrl(t.url), vis=!!shown[t.id];
          return h('div',{class:'esp-tr'},
            h('span',{class:'esp-tool'},u?h('a',{href:u,target:'_blank',rel:'noopener noreferrer'},t.nome):h('strong',null,t.nome)),
            h('span',{class:'esp-val'},t.valor?money(t.valor):'Grátis',t.valor?h('small',null,' / '+cobrL(t.cobranca)):null),
            h('span',{class:'esp-cred'},t.login?h('span',{class:'esp-mono'},t.login):h('span',{class:'esp-faint'},'—'),t.login?ib(I.copy,'Copiar login',()=>copy(t.login,'Login')):null),
            h('span',{class:'esp-cred'},t.senha?h('span',{class:'esp-mono'},vis?t.senha:'••••••••'):h('span',{class:'esp-faint'},'—'),
              t.senha?ib(vis?I.eyeOff:I.eye,vis?'Ocultar senha':'Mostrar senha',()=>{ shown[t.id]=!vis; rerender(); }):null,
              t.senha?ib(I.copy,'Copiar senha',()=>copy(t.senha,'Senha')):null)); }),
        h('div',{class:'esp-tr tf'},h('span',null,'Total estimado por mês'),h('strong',null,money(mensal)),h('span',null,''),h('span',null,'')))
      :h('p',{class:'mt-empty'},'Nenhuma ferramenta cadastrada. Clique em Editar para adicionar.')));
}

/* ---------- página ---------- */
function render(id,root){
  if(!loaded){ root.replaceChildren(h('p',{class:'mt-empty big'},'Carregando…')); return; }
  const hr=()=>h('hr',{class:'pj-div'});
  root.replaceChildren(h('div',{class:'pj-page esp-page fill'},head(),hr(),kanban(),hr(),metrics(),hr(),ferramentas()));
}
window.PJ_ESP={
  has:id=>id===ID,
  count:()=>1,
  cards:()=>[card()],
  render:(id,root)=>render(id,root)
};
// Sistema aberto direto na volta de um login (YouTube/TikTok): só depois de tudo declarado.
try{ if(A.route) ytFromRoute(A.route.view,A.route.sub); }catch(e){ console.error(e); }
rerender();
})();
