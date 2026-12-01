/* Módulo Projetos: cards dos projetos ativos, página do projeto (etapas, cronograma e links)
   e a página do cliente (projeto.html), que usa o mesmo desenho em modo só leitura. */
(function(){
'use strict';

/* ---------- utilidades (também usadas por projeto.html, sem window.APP) ---------- */
function h(tag,attrs,...kids){
  const el=document.createElement(tag);
  if(attrs) for(const k in attrs){
    const v=attrs[k];
    if(v==null||v===false) continue;
    if(k==='class') el.className=v;
    else if(k==='html') el.innerHTML=v; // só ícones fixos
    else if(k.startsWith('on')) el.addEventListener(k.slice(2),v);
    else el.setAttribute(k,v===true?'':v);
  }
  for(const c of kids.flat()){ if(c==null||c===false) continue; el.append(c.nodeType?c:document.createTextNode(String(c))); }
  return el;
}
const pad=n=>String(n).padStart(2,'0');
const ymd=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const todayStr=()=>ymd(new Date());
const fmtDate=s=>{ if(!s) return '—'; const [y,m,d]=s.split('-'); return d+'/'+m+'/'+y; };
const fmtShort=s=>s?s.slice(8,10)+'/'+s.slice(5,7):'?';
const MON3=['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'];
const parseD=s=>{ const [y,m,d]=s.split('-').map(Number); return new Date(y,m-1,d); };
function addDays(s,n){ const d=parseD(s); d.setDate(d.getDate()+n); return ymd(d); }
const diffDays=(a,b)=>Math.round((parseD(b)-parseD(a))/864e5);
function safeUrl(u){
  u=String(u||'').trim(); if(!u) return '';
  if(!/^https?:\/\//i.test(u)){ if(/^[\w-]+(\.[\w-]+)+([/?#].*)?$/i.test(u)) u='https://'+u; else return ''; }
  try{ const x=new URL(u); return x.protocol==='https:'||x.protocol==='http:'?x.href:''; }catch(e){ return ''; }
}
const hostOf=u=>{ try{ const x=new URL(u); return (x.hostname.replace(/^www\./,'')+x.pathname).replace(/\/$/,''); }catch(e){ return ''; } };
function phoneDigits(p){ let d=String(p||'').replace(/\D/g,''); if(d.length===10||d.length===11) d='55'+d; return d; }
function instaUrl(v){ v=String(v||'').trim(); if(!v) return ''; if(/^@?[\w.]+$/.test(v)) return 'https://instagram.com/'+v.replace(/^@/,''); return safeUrl(v); }

const EMAILS=['contato@rmnd.com.br','vick@rmnd.com.br','dan@rmnd.com.br'];
const DEFAULT_CFG={whatsapp:'',waVick:'',waDan:'',site:'https://rmnd.com.br',biblioteca:'',insta:'',playlist:''};
const STATE_L={done:'Concluída',now:'Em andamento',late:'Atrasada',next:'A fazer'};
function stageState(s,today){ if(s.done) return 'done'; if(s.fim&&s.fim<today) return 'late'; if(s.ini&&s.ini<=today) return 'now'; return 'next'; }
// Final estimado = último dia do último item do cronograma (etapas e subetapas); sem datas, vale o informado.
const stagesEnd=p=>(p.etapas||[]).flatMap(s=>[s.fim,...(s.sub||[]).map(x=>x.fim)]).filter(Boolean).sort().pop()||'';
const endOf=p=>stagesEnd(p)||p.fim||'';
const progressOf=p=>{ const e=p.etapas||[]; return e.length?e.filter(x=>x.done).length/e.length:0; };

const SV=p=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+p+'</svg>';
const IC={
  grip:'<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/></svg>',
  pix:SV('<path d="M12 2.8l3.4 3.4-2.3 2.3a1.6 1.6 0 0 1-2.2 0L8.6 6.2z"/><path d="M12 21.2l-3.4-3.4 2.3-2.3a1.6 1.6 0 0 1 2.2 0l2.3 2.3z"/><path d="M2.8 12l3.4-3.4 2.3 2.3a1.6 1.6 0 0 1 0 2.2l-2.3 2.3z"/><path d="M21.2 12l-3.4 3.4-2.3-2.3a1.6 1.6 0 0 1 0-2.2l2.3-2.3z"/>'),
  copy:SV('<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>'),
  board:SV('<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M7 7h4v4H7zM14 8h3M14 12h3M7 16h10"/>'),
  wa:SV('<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/>'),
  mail:SV('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>'),
  file:SV('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>'),
  sign:SV('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="M8 17c1.5-2 2.5-2 3 0s1.5 1 2.5-.5"/>'),
  group:SV('<circle cx="9" cy="8" r="3"/><path d="M3 20a6 6 0 0 1 12 0"/><path d="M16 5a3 3 0 0 1 0 6M21 20a6 6 0 0 0-4-5.6"/>'),
  globe:SV('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>'),
  book:SV('<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5M8 7h7"/>'),
  insta:SV('<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><path d="M17.5 6.5h.01"/>'),
  music:SV('<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>'),
  out:SV('<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>'),
  flag:SV('<path d="M5 21V4"/><path d="M5 4h11l-2 4 2 4H5"/>'),
  clock:SV('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
  cal:SV('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>'),
  check:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5L20 7"/></svg>',
  chev:SV('<path d="M9 6l6 6-6 6"/>'),
  x:SV('<path d="M6 6l12 12M18 6L6 18"/>'),
  plus:SV('<path d="M12 5v14M5 12h14"/>'),
  up:SV('<path d="M6 15l6-6 6 6"/>'),
  link:SV('<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>')
};

/* ---------- peças visuais ---------- */
function ring(ratio,sm){
  const r=sm?26:50, sw=sm?7:11, S=(r+sw)*2, c=S/2, C=2*Math.PI*r;
  const col=ratio>=1?'var(--ok)':'var(--c-backlog)';
  const arc=ratio>0?'<circle cx="'+c+'" cy="'+c+'" r="'+r+'" fill="none" stroke="'+col+'" stroke-width="'+sw+'" stroke-linecap="round" stroke-dasharray="'+(C*Math.min(1,ratio)).toFixed(2)+' '+C.toFixed(2)+'" transform="rotate(-90 '+c+' '+c+')"/>':'';
  return h('div',{class:'pj-ring'+(sm?' sm':''),role:'img','aria-label':Math.round(ratio*100)+'% concluído',
    html:'<svg viewBox="0 0 '+S+' '+S+'" aria-hidden="true"><circle cx="'+c+'" cy="'+c+'" r="'+r+'" fill="none" stroke="var(--card-2)" stroke-width="'+sw+'"/>'+arc+'</svg>'},
    h('span',{class:'pj-ring-v'},Math.round(ratio*100)+'%'));
}
const fact=(l,v,ic)=>h('div',{class:'pj-fact'+(ic?' has-ic':'')},ic?h('i',{class:'pj-fact-ic',html:ic}):null,h('span',null,l),h('strong',null,v));
// Duração do início ao fim (inclusive) em meses e dias: "2 meses e 20 dias".
function durTxt(a,b){
  if(!a||!b||b<a) return '—';
  const A=parseD(a), B=parseD(addDays(b,1));
  let m=(B.getFullYear()-A.getFullYear())*12+B.getMonth()-A.getMonth();
  const at=k=>{ const last=new Date(A.getFullYear(),A.getMonth()+k+1,0).getDate(); return new Date(A.getFullYear(),A.getMonth()+k,Math.min(A.getDate(),last)); };
  if(at(m)>B) m--;
  const d=Math.round((B-at(m))/864e5);
  const ms=m>0?m+(m===1?' mês':' meses'):'', ds=d>0?d+(d===1?' dia':' dias'):'';
  return ms&&ds?ms+' e '+ds:(ms||ds||'—');
}

const MONTHS_L=['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
const tlScroll={};   // posição da rolagem horizontal por projeto (mantém ao redesenhar)
/* Cronograma por dia: meses e números dos dias no topo, fins de semana destacados,
   etapas numeradas (01, 02…) e subetapas (1.1, 1.2…). */
function timeline(p,opt){
  opt=opt||{}; const ed=!!opt.editable;
  const st=p.etapas||[], today=todayStr();
  if(!st.length) return h('p',{class:'pj-muted'},ed?'Nenhuma etapa ainda. Em "Editar etapas" você importa da proposta ou cola a lista.':'O cronograma aparece quando as etapas forem cadastradas.');
  const all=[]; st.forEach(s=>{ all.push(s); (s.sub||[]).forEach(x=>all.push(x)); });
  const dated=all.filter(s=>s.ini&&s.fim);
  const a=[p.inicio,...dated.map(s=>s.ini)].filter(Boolean).sort()[0];
  const b=endOf(p);
  if(!dated.length||!a||!b||b<a) return h('p',{class:'pj-muted'},'Defina as datas das etapas para ver o cronograma.');
  const D=diffDays(a,b)+1;
  const pc=n=>(n/D*100).toFixed(4)+'%';
  const days=[]; for(let i=0;i<D;i++){ const s=addDays(a,i), dt=parseD(s); days.push({s,d:dt.getDate(),wd:dt.getDay(),m:dt.getMonth(),y:dt.getFullYear()}); }
  const isWe=x=>x.wd===0||x.wd===6;
  // Recessos e feriados: dias apagados no cronograma.
  const rec={};
  (p.recessos||[]).forEach(r=>{ if(!r.ini) return; const f=r.fim&&r.fim>=r.ini?r.fim:r.ini; for(let d=r.ini;d<=f;d=addDays(d,1)) rec[d]=r.nome||'Recesso/feriado'; });
  // Mês no topo: o primeiro rótulo some se o mês seguinte começa logo em seguida (evita sobrepor).
  const starts=days.map((x,i)=>[x,i]).filter(([x,i])=>i===0||x.d===1);
  const mons=starts.filter(([x,i],k)=>!(i===0&&starts[1]&&starts[1][1]<5))
    .map(([x,i])=>h('span',{class:'tl-mon',style:'left:'+pc(i)},MONTHS_L[x.m]+' '+x.y));
  const dayEls=days.map((x,i)=>h('span',{class:'tl-day'+(isWe(x)?' we':'')+(rec[x.s]?' rec':'')+(x.s===today?' today':''),style:'left:'+pc(i)+';width:'+pc(1),
    title:fmtDate(x.s)+(rec[x.s]?' · '+rec[x.s]:'')},h('span',null,x.d)));
  const shade=days.map((x,i)=>isWe(x)&&!rec[x.s]?h('span',{class:'tl-we',style:'left:'+pc(i)+';width:'+pc(1)}):null);
  const recEls=days.map((x,i)=>rec[x.s]?h('span',{class:'tl-rec',style:'left:'+pc(i)+';width:'+pc(1),title:rec[x.s]}):null);
  const ti=days.findIndex(x=>x.s===today);
  const rowEl=(s,num,isSub,onTog)=>{
    const state=stageState(s,today);
    const box=ed
      ? h('input',{type:'checkbox',checked:s.done?'checked':null,'aria-label':'Concluir '+(isSub?'subetapa ':'etapa ')+num+': '+s.nome,onchange:onTog})
      : h('span',{class:'pj-tick'+(s.done?' on':''),html:s.done?IC.check:''});
    const bar=s.ini&&s.fim
      ? [h('span',{class:'tl-bar '+state,style:'left:'+pc(Math.max(0,diffDays(a,s.ini)))+';width:'+pc(diffDays(s.ini,s.fim)+1),
          title:num+'. '+s.nome+' · '+fmtDate(s.ini)+' a '+fmtDate(s.fim)+' · '+STATE_L[state]}),
         h('span',{class:'tl-dates',style:'left:'+pc(diffDays(a,s.fim)+1)},fmtShort(s.ini)+' → '+fmtShort(s.fim))]
      : h('span',{class:'tl-nodate'},'sem data');
    return h('div',{class:'tl-row'+(isSub?' sub':'')+(s.done?' done':'')},
      h(ed?'label':'div',{class:'tl-lab'},box,h('span',{class:'tl-n'},num),h('span',{class:'tl-nm'},s.nome)),
      h('div',{class:'tl-track'},bar));
  };
  const rows=[];
  st.forEach((s,i)=>{
    rows.push(rowEl(s,String(i+1).padStart(2,'0'),false,()=>opt.onToggle&&opt.onToggle(s.id)));
    (s.sub||[]).forEach((x,j)=>rows.push(rowEl(x,(i+1)+'.'+(j+1),true,()=>opt.onToggleSub&&opt.onToggleSub(s.id,x.id))));
  });
  const key=(p.nome||'')+'|'+(p.inicio||'');
  const scroller=h('div',{class:'tl',style:'--days:'+D},
    h('div',{class:'tl-in'},
      h('div',{class:'tl-head'},h('div',{class:'tl-corner'}),
        h('div',{class:'tl-area'},h('div',{class:'tl-mons'},mons),h('div',{class:'tl-days'},dayEls))),
      h('div',{class:'tl-rows'},
        h('div',{class:'tl-shade','aria-hidden':'true'},shade,ti>=0?h('span',{class:'tl-today',style:'left:'+pc(ti+.5)}):null),
        rows,
        h('div',{class:'tl-recs','aria-hidden':'true'},recEls))));
  scroller.addEventListener('scroll',()=>{ tlScroll[key]=scroller.scrollLeft; },{passive:true});
  // Abre já mostrando o dia de hoje (ou onde a pessoa tinha parado).
  requestAnimationFrame(()=>{
    if(scroller.scrollWidth<=scroller.clientWidth) return;
    if(key in tlScroll){ scroller.scrollLeft=tlScroll[key]; return; }
    const t=scroller.querySelector('.tl-day.today'), lab=scroller.querySelector('.tl-corner');
    if(t&&lab) scroller.scrollLeft=Math.max(0,t.getBoundingClientRect().left-scroller.getBoundingClientRect().left-lab.offsetWidth-t.offsetWidth*3);
  });
  return h('div',{class:'tl-wrap'},scroller,
    h('div',{class:'legend tl-legend'},['done','now','late','next'].map(k=>h('span',null,h('i',{class:'tl-k '+k}),STATE_L[k])),
      Object.keys(rec).length?h('span',null,h('i',{class:'tl-k rec'}),'Recesso/feriado'):null));
}

/* Página completa do projeto (estrutura do Figma "Site-RMND"). opt.editable liga os botões de edição (uso interno). */
let kickSubOpen=null, kickDrag=null;   // kickDrag: o que está sendo arrastado na lista de tarefas do cliente
   // tarefa do cliente com o campo de subtarefa aberto
function tile(icon,label,url,sub,onMissing){
  if(!url) return onMissing?h('button',{type:'button',class:'pj-tile missing',onclick:onMissing},
    h('span',{class:'ic',html:IC.plus}),h('strong',null,label),h('small',null,'Adicionar link')):null;
  const mail=url.startsWith('mailto:');
  return h('a',{class:'pj-tile',href:url,target:mail?null:'_blank',rel:'noopener noreferrer'},
    h('span',{class:'ic',html:icon}),h('strong',null,label),h('small',null,sub||hostOf(url)),h('span',{class:'go',html:IC.out}));
}
// PIX da REMIND: clicar copia a chave (CNPJ).
const PIX={key:'29878842000122',fmt:'29.878.842/0001-22',razao:'REMIND BRAND EXPERIENCE LTDA',banco:'Banco Inter'};
function pixTile(){
  const msg=h('em',{class:'pj-pix-msg','aria-live':'polite'},'Clique para copiar a chave');
  const b=h('button',{type:'button',class:'pj-tile pj-pix','aria-label':'Copiar a chave PIX da REMIND, CNPJ '+PIX.fmt},
    h('span',{class:'ic',html:IC.pix}),h('strong',null,'PIX da REMIND®'),
    h('span',{class:'pj-pix-key',title:'Chave PIX (CNPJ)'},PIX.fmt),
    h('small',null,PIX.razao),h('small',null,PIX.banco),msg,
    h('span',{class:'go',html:IC.copy}));
  let tm=null;
  const done=ok=>{ msg.textContent=ok?'Chave copiada!':'Copie: '+PIX.key; b.classList.toggle('copied',ok); clearTimeout(tm); tm=setTimeout(()=>{ msg.textContent='Clique para copiar a chave'; b.classList.remove('copied'); },2500); };
  b.addEventListener('click',()=>{
    const fallback=()=>{ try{ const t=document.createElement('textarea'); t.value=PIX.key; t.setAttribute('readonly',''); t.style.cssText='position:fixed;opacity:0'; document.body.append(t); t.select(); const ok=document.execCommand('copy'); t.remove(); done(ok); }catch(e){ done(false); } };
    if(navigator.clipboard&&window.isSecureContext) navigator.clipboard.writeText(PIX.key).then(()=>done(true),fallback); else fallback();
  });
  return b;
}
function tileGroup(title,btn,tiles,ed,cls){
  const t=tiles.filter(Boolean);
  if(!t.length&&!ed) return null;
  return h('section',{class:'pj-group'},h('div',{class:'pj-group-head'},h('h3',null,title),btn||null),h('div',{class:cls||'pj-tiles'},t));
}
// Linha horizontal (Contato / Mais sobre a REMIND): mesmo conteúdo do bloco, em formato de faixa.
function bar(icon,label,url,sub,onMissing){
  const el=tile(icon,label,url,sub,onMissing);
  if(el) el.classList.replace('pj-tile','pj-bar');
  return el;
}
function personWa(cfg,key,name,p){
  const d=phoneDigits(cfg[key])||phoneDigits(cfg.whatsapp); if(!d) return '';
  return 'https://wa.me/'+d+'?text='+encodeURIComponent('Olá, '+name+'! Tudo bem? Quero falar sobre o projeto '+(p.nome||'')+'.');
}
function page(p,cfg,opt){
  opt=opt||{}; cfg={...DEFAULT_CFG,...(cfg||{})};
  const ed=!!opt.editable, L=p.links||{}, st=p.etapas||[], today=todayStr();
  const btn=(label,fn)=>ed?h('button',{type:'button',class:'btn-mini',onclick:fn},label):null;
  const miss=fn=>ed?fn:null;
  const done=st.filter(s=>s.done).length;
  const cur=st.find(s=>!s.done);
  const late=st.filter(s=>stageState(s,today)==='late').length;

  const top=h('div',{class:'pj-top'},
    h('section',{class:'pj-hero'},
      h('span',{class:'pj-label'},p.cliente||'Cliente'),
      h('h2',null,p.nome||'Projeto'),
      p.objetivo?h('div',{class:'pj-fact pj-obj-wrap'},h('span',null,'Objetivo do projeto'),h('p',{class:'pj-obj'},p.objetivo))
        :ed?h('button',{type:'button',class:'btn-mini pj-obj-add',onclick:opt.onEditInfo},'+ Adicionar o objetivo do projeto'):null,
      h('div',{class:'pj-facts'},
        fact('Início',fmtDate(p.inicio),IC.cal),
        fact('Final estimado',fmtDate(endOf(p)),IC.flag),
        fact('Duração',durTxt(p.inicio,endOf(p)),IC.clock))),
    h('section',{class:'pj-prog'},
      h('span',{class:'pj-label'},'Progresso'),
      ring(progressOf(p)),
      h('span',{class:'pj-prog-t'},done+' de '+st.length+' etapas concluídas'),
      late?h('span',{class:'pj-tag late'},late===1?'1 etapa atrasada':late+' etapas atrasadas'):null));

  // Cronograma (sem abas): etapas e subetapas numeradas, marcadas como feitas direto aqui.
  const board=h('section',{class:'pj-group'},
    h('div',{class:'pj-group-head'},h('h3',null,'Cronograma'),
      st.length?h('span',{class:'pj-kick-count'},done+' de '+st.length+' etapas concluídas'):null,
      btn('Editar etapas',opt.onEditStages)),
    h('div',{class:'pj-board pj-tl-board'},timeline(p,opt)));

  const editInfo=miss(opt.onEditInfo), editRemind=miss(opt.onEditRemind);
  const links=tileGroup('Links importantes',btn('Editar',opt.onEditInfo),[
    tile(IC.board,'Mesa digital',safeUrl(L.miro),'Miro do projeto',editInfo),
    tile(IC.group,'Grupo do projeto no WhatsApp',safeUrl(L.grupo),'Entrar no grupo',editInfo),
    tile(IC.file,'Proposta comercial',safeUrl(L.proposta),'Abrir proposta',editInfo),
    tile(IC.sign,'Contrato',safeUrl(L.contrato),'Abrir contrato',editInfo),
    pixTile()],ed,'pj-tiles five');
  const contato=tileGroup('Contato',btn('Editar',opt.onEditRemind),[
    bar(IC.wa,'WhatsApp Vick',personWa(cfg,'waVick','Vick',p),'Mandar mensagem',editRemind),
    bar(IC.mail,'E-mail Vick','mailto:vick@rmnd.com.br','vick@rmnd.com.br'),
    bar(IC.wa,'WhatsApp Danilo',personWa(cfg,'waDan','Danilo',p),'Mandar mensagem',editRemind),
    bar(IC.mail,'E-mail Danilo','mailto:dan@rmnd.com.br','dan@rmnd.com.br')],ed,'pj-bars');
  const mais=tileGroup('Mais sobre a REMIND®',btn('Editar',opt.onEditRemind),[
    bar(IC.globe,'Site',safeUrl(cfg.site),'',editRemind),
    bar(IC.book,'Biblioteca',safeUrl(cfg.biblioteca),'',editRemind),
    bar(IC.insta,'Instagram',instaUrl(cfg.insta),'',editRemind),
    bar(IC.music,'Playlist',safeUrl(cfg.playlist),'Spotify',editRemind)],ed,'pj-bars');

  // Tarefas do cliente (kickoff): checklist numerado, cada tarefa pode ter subtarefas.
  const kick=Array.isArray(p.kickoff)?p.kickoff:[];
  let kickSec=null;
  if(kick.length||ed){
    const kd=kick.filter(k=>k.done).length;
    const save=next=>opt.onKickoff&&opt.onKickoff(next);
    const kid=()=>'k'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
    const now=()=>new Date().toISOString();
    // Atualiza uma tarefa (ou uma subtarefa dela) e grava a lista inteira.
    const upd=(id,fn,sid)=>save(kick.map(x=>{
      if(x.id!==id) return x;
      if(!sid) return fn(x);
      return {...x,sub:(x.sub||[]).map(y=>y.id===sid?fn(y):y)};
    }));
    const flip=x=>({...x,done:!x.done,doneAt:x.done?null:now()});
    // Reorganizar arrastando pela alça (ou com as setas ↑ ↓ com a alça em foco).
    const clearDrop=()=>document.querySelectorAll('.drop-before,.drop-after,.drop-into').forEach(x=>x.classList.remove('drop-before','drop-after','drop-into'));
    const moveTask=(id,toId,after)=>{
      const a=kick.slice(), from=a.findIndex(x=>x.id===id); if(from<0||id===toId) return;
      const [it]=a.splice(from,1); let to=a.findIndex(x=>x.id===toId); if(to<0) return; if(after) to++;
      a.splice(to,0,it); save(a);
    };
    const moveSub=(d,toParent,toSid,after)=>{
      const src=kick.find(x=>x.id===d.parent); if(!src) return;
      const it=(src.sub||[]).find(y=>y.id===d.id); if(!it||d.id===toSid) return;
      const a=kick.map(x=>({...x,sub:(x.sub||[]).filter(y=>y.id!==d.id)}));
      const dst=a.find(x=>x.id===toParent); if(!dst) return;
      let to=toSid?dst.sub.findIndex(y=>y.id===toSid):dst.sub.length; if(to<0) to=dst.sub.length; else if(toSid&&after) to++;
      dst.sub.splice(to,0,it); save(a);
    };
    const nudge=(d,dir)=>{
      if(d.type==='task'){ const i=kick.findIndex(x=>x.id===d.id), j=i+dir; if(j<0||j>=kick.length) return; moveTask(d.id,kick[j].id,dir>0); }
      else{ const par=kick.find(x=>x.id===d.parent), list=(par&&par.sub)||[], i=list.findIndex(y=>y.id===d.id), j=i+dir; if(j<0||j>=list.length) return; moveSub(d,d.parent,list[j].id,dir>0); }
      const g=document.getElementById('pj-grip-'+d.id); if(g) g.focus();
    };
    // Arrasto com ponteiro (mouse, caneta ou toque): segura a alça, solta na posição nova.
    const findTarget=(d,x,y)=>{
      const el=document.elementFromPoint(x,y); if(!el) return null;
      if(d.type==='task'){
        const li=el.closest('.pj-kick-item'); if(!li||!li.dataset.kid) return null;
        const rc=li.getBoundingClientRect(); return {el:li,cls:y>rc.top+rc.height/2?'drop-after':'drop-before',kid:li.dataset.kid};
      }
      const sub=el.closest('.pj-kick-i.sub');
      if(sub&&sub.dataset.sid){ const rc=sub.getBoundingClientRect(); return {el:sub,cls:y>rc.top+rc.height/2?'drop-after':'drop-before',parent:sub.dataset.parent,sid:sub.dataset.sid}; }
      const li=el.closest('.pj-kick-item'); if(!li||!li.dataset.kid) return null;
      const main=li.querySelector(':scope > .pj-kick-i'); return {el:main,cls:'drop-into',parent:li.dataset.kid,sid:null};
    };
    const grip=(d,label)=>{
      const b=h('button',{type:'button',class:'pj-kick-grip',id:'pj-grip-'+d.id,title:'Arraste para reorganizar',
        'aria-label':'Mover '+label.toLowerCase()+'. Arraste ou use as setas para cima e para baixo',html:IC.grip});
      let st=null;
      b.addEventListener('pointerdown',e=>{
        if(e.button!==0) return; e.preventDefault();
        st={x:e.clientX,y:e.clientY,on:false,t:null}; b.setPointerCapture(e.pointerId);
      });
      b.addEventListener('pointermove',e=>{
        if(!st) return;
        if(!st.on){ if(Math.abs(e.clientY-st.y)<4&&Math.abs(e.clientX-st.x)<4) return; st.on=true; kickDrag=d; const rw=b.closest('.pj-kick-i'); if(rw) rw.classList.add('dragging'); document.body.classList.add('pj-dragging'); }
        const t=findTarget(d,e.clientX,e.clientY);
        if(!t||(t.el.classList.contains(t.cls))){ if(!t){ clearDrop(); st.t=null; } return; }
        clearDrop(); t.el.classList.add(t.cls); st.t=t;
      });
      const end=drop=>{
        if(!st) return; const t=st.t, on=st.on; st=null; kickDrag=null; clearDrop();
        const rw=b.closest('.pj-kick-i'); if(rw) rw.classList.remove('dragging'); document.body.classList.remove('pj-dragging');
        if(!drop||!on||!t) return;
        const after=t.cls==='drop-after';
        if(d.type==='task'){ if(t.kid!==d.id) moveTask(d.id,t.kid,after); }
        else if(t.sid!==d.id&&!(t.cls==='drop-into'&&t.parent===d.parent)) moveSub(d,t.parent,t.sid,after);
      };
      b.addEventListener('pointerup',()=>end(true));
      b.addEventListener('pointercancel',()=>end(false));
      b.addEventListener('keydown',e=>{
        if(e.key==='ArrowUp'||e.key==='ArrowDown'){ e.preventDefault(); nudge(d,e.key==='ArrowUp'?-1:1); }
        if(e.key==='Escape'&&st){ e.stopPropagation(); end(false); }
      });
      return b;
    };
    const row=(k,num,label,onToggle,onText,onDel,extra,cls,drag)=>{
      const n=h('span',{class:'pj-kick-n'},num);
      if(!ed) return h('div',{class:'pj-kick-i'+(cls||'')+(k.done?' done':'')},
        h('span',{class:'pj-tick'+(k.done?' on':''),html:k.done?IC.check:''}),n,
        h('span',{class:'pj-kick-t'},k.text||''));
      const cb=h('input',{type:'checkbox',checked:k.done?'checked':null,'aria-label':label+' feita',onchange:onToggle});
      const tx=h('input',{class:'pj-kick-in',value:k.text||'','aria-label':'Texto da '+label.toLowerCase()});
      tx.addEventListener('change',()=>{ const v=tx.value.trim(); if(!v){ tx.value=k.text||''; return; } if(v!==k.text) onText(v); });
      tx.addEventListener('keydown',e=>{ if(e.key==='Enter'){ e.preventDefault(); tx.blur(); } });
      const dataAttrs=drag&&drag.type==='sub'?{'data-sid':drag.id,'data-parent':drag.parent}:{};
      return h('div',{class:'pj-kick-i'+(cls||'')+(k.done?' done':''),...dataAttrs},drag?grip(drag,label):null,cb,n,tx,extra||null,
        h('button',{type:'button',class:'icon-btn','aria-label':'Remover '+label.toLowerCase(),title:'Remover',html:IC.x,
          onclick:()=>{ if(confirm('Remover "'+(k.text||'')+'"?')) onDel(); }}));
    };
    const items=kick.map((k,i)=>{
      const subs=Array.isArray(k.sub)?k.sub:[];
      const n=String(i+1).padStart(2,'0');
      const open=ed&&kickSubOpen===k.id;
      const addSubBtn=ed?h('button',{type:'button',class:'btn-mini pj-kick-subbtn',title:'Adicionar subtarefa',
        onclick:()=>{ kickSubOpen=k.id; const w=document.getElementById('pj-ksub-'+k.id); if(w){ w.hidden=false; w.querySelector('input').focus(); } }},'+ Subtarefa'):null;
      const subRows=subs.map((sb,j)=>row(sb,(i+1)+'.'+(j+1),'Subtarefa '+(i+1)+'.'+(j+1),
        ()=>upd(k.id,flip,sb.id),v=>upd(k.id,y=>({...y,text:v}),sb.id),
        ()=>upd(k.id,x=>({...x,sub:(x.sub||[]).filter(y=>y.id!==sb.id)})),null,' sub',{type:'sub',id:sb.id,parent:k.id}));
      let addSub=null;
      if(ed){
        const si=h('input',{class:'input',placeholder:'Nova subtarefa','aria-label':'Nova subtarefa da tarefa '+(i+1)});
        const push=()=>{ const v=si.value.trim(); if(!v){ si.focus(); return; }
          kickSubOpen=k.id;
          upd(k.id,x=>({...x,sub:[...(x.sub||[]),{id:kid(),text:v,done:false}]}));
          const again=document.querySelector('#pj-ksub-'+k.id+' input'); if(again) again.focus(); };
        si.addEventListener('keydown',e=>{ if(e.key==='Enter'){ e.preventDefault(); push(); } if(e.key==='Escape'){ e.stopPropagation(); kickSubOpen=null; addSub.hidden=true; } });
        addSub=h('div',{class:'pj-kick-subadd',id:'pj-ksub-'+k.id,hidden:open?null:'hidden'},
          h('span',{class:'pj-kick-sp'}),h('span',{class:'pj-kick-n'},(i+1)+'.'+(subs.length+1)),si,
          h('button',{type:'button',class:'btn-mini',onclick:push},'Adicionar'),
          h('button',{type:'button',class:'btn-mini',onclick:()=>{ kickSubOpen=null; addSub.hidden=true; }},'Fechar'));
      }
      const main=row(k,n,'Tarefa '+(i+1),()=>upd(k.id,flip),v=>upd(k.id,x=>({...x,text:v})),()=>save(kick.filter(x=>x.id!==k.id)),
          subs.length&&!ed?null:addSubBtn,'',{type:'task',id:k.id});
      const li=h('li',{class:'pj-kick-item','data-kid':k.id},main,
        subRows.length?h('div',{class:'pj-kick-subs'},subRows):null,
        addSub);
      return li;
    });
    let add=null;
    if(ed){
      const ni=h('input',{class:'input',id:'pj-kick-new',placeholder:'Nova tarefa para o cliente. Ex.: Enviar o logo atual em vetor','aria-label':'Nova tarefa do cliente'});
      const push=()=>{ const v=ni.value.trim(); if(!v){ ni.focus(); return; }
        save([...kick,{id:kid(),text:v,done:false,sub:[]}]);
        const again=document.getElementById('pj-kick-new'); if(again) again.focus(); };
      ni.addEventListener('keydown',e=>{ if(e.key==='Enter'){ e.preventDefault(); push(); } });
      add=h('div',{class:'pj-kick-add'},h('span',{class:'pj-kick-sp'}),h('span',{class:'pj-kick-n'},String(kick.length+1).padStart(2,'0')),ni,
        h('button',{type:'button',class:'btn',onclick:push},h('span',{html:IC.plus,style:'display:flex'}),'Adicionar'));
    }
    kickSec=h('section',{class:'pj-group'},
      h('div',{class:'pj-group-head'},h('h3',null,'Tarefas '+(p.cliente||'do cliente')),kick.length?h('span',{class:'pj-kick-count'},kd+' de '+kick.length+' feitas'):null),
      h('div',{class:'pj-board pj-kick'},
        kick.length?h('ol',{class:'pj-kick-list'},items):h('p',{class:'pj-muted'},'Nenhuma tarefa ainda. Liste aqui o que o cliente precisa fazer para o projeto começar.'),
        add));
  }
  const hr=()=>h('hr',{class:'pj-div'});
  return h('div',{class:'pj-page fill'+(ed?'':' pub-mode')},top,hr(),kickSec?[kickSec,hr()]:null,board,
    links?[hr(),links]:null,
    contato||mais?[hr(),h('div',{class:'pj-duo'},contato,mais)]:null);
}

/* ---------- logo do cliente (imagem reduzida guardada no cadastro do cliente) ----------
   Compartilhado: o formulário do cliente no módulo Cadastro usa via window.PROJ_VIEW.logoField. */
function logoField(d,o){
  o=o||{}; const say=o.toast||(()=>{}), redo=o.rerender||(()=>{});
  const file=h('input',{type:'file',id:'pm-logo',class:'pj-logo-file',accept:'image/png,image/jpeg,image/webp,image/svg+xml'});
  file.addEventListener('change',()=>{
    const f=file.files&&file.files[0]; if(!f) return;
    readLogo(f).then(url=>{ d.logo=url; redo(); say('Logo carregado. Salve o cadastro para gravar.'); },e=>say(e.message||'Não foi possível ler a imagem'));
  });
  return h('div',{class:'field'},h('span',{class:'sec-label'},'Logo do cliente'),
    h('div',{class:'pj-logo-row'},
      h('div',{class:'pj-logo-prev'},d.logo?h('img',{src:d.logo,alt:'Logo do cliente'}):h('span',null,'Sem logo')),
      h('label',{class:'btn',for:'pm-logo'},d.logo?'Trocar imagem':'Enviar imagem'),file,
      d.logo?h('button',{type:'button',class:'btn-mini',onclick:()=>{ d.logo=''; redo(); }},'Remover'):null),
    h('p',{class:'m-note'},'PNG, JPG, WEBP ou SVG. Aparece na página dos projetos deste cliente, ao lado do logo da Remind. O fundo é escuro: prefira a versão clara do logo.'));
}
function readLogo(f){
  return new Promise((ok,fail)=>{
    if(!/^image\/(png|jpeg|webp|svg\+xml)$/.test(f.type)) return fail(new Error('Use uma imagem PNG, JPG, WEBP ou SVG'));
    const rd=new FileReader();
    rd.onerror=()=>fail(new Error('Não foi possível ler a imagem'));
    rd.onload=()=>{
      const src=rd.result;
      if(f.type==='image/svg+xml'){ return src.length<=200000?ok(src):fail(new Error('SVG muito grande (máx. 150 KB)')); }
      const img=new Image();
      img.onerror=()=>fail(new Error('Não foi possível ler a imagem'));
      img.onload=()=>{
        const k=Math.min(1,600/img.width,240/img.height);
        const c=document.createElement('canvas'); c.width=Math.max(1,Math.round(img.width*k)); c.height=Math.max(1,Math.round(img.height*k));
        c.getContext('2d').drawImage(img,0,0,c.width,c.height);
        let url=c.toDataURL('image/png');
        if(url.length>300000) url=c.toDataURL('image/webp',0.9);
        url.length>400000?fail(new Error('Imagem muito grande. Tente um arquivo menor.')):ok(url);
      };
      img.src=src;
    };
    rd.readAsDataURL(f);
  });
}
/* Link amigável da página do cliente: gestao.rmnd.com.br/<cliente>/<projeto>.
   O espelho fica em projetosPublic/<SLUG_DOC + cliente--projeto> (o prefixo garante o tamanho mínimo da regra). */
const slugify=s=>String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,60)||'projeto';
const SLUG_RE=/^[a-z0-9-]{1,80}\/[a-z0-9-]{1,80}$/;
const slugDoc=slug=>'pagina-do-projeto--'+slug.replace('/','--');
window.PROJ_VIEW={page,slugDoc,SLUG_RE,logoField};

/* =================== módulo interno (só no sistema) =================== */
const A=window.APP; if(!A) return;
const {toast,newId}=A;
const LKEY='remind-projetos';
let pdb=null, loaded=false, fromServer=false;
let P={};                       // id -> projeto
let cfg={...DEFAULT_CFG};
let clientes={};
let route='';                   // '' = lista; senão id do projeto
let M=null;                     // modal: {type,id,draft}
let writing=Promise.resolve();
const nowIso=()=>new Date().toISOString();

function token(){ const a=new Uint8Array(18); crypto.getRandomValues(a); const c='ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'; return Array.from(a,x=>c[x%c.length]).join(''); }
function saveLocal(){ try{ localStorage.setItem(LKEY,JSON.stringify({P,cfg})); }catch(e){} }
// O que vai para a página do cliente: só o necessário para ela.
function mirrorOf(p){
  return {cliente:p.cliente||'',nome:p.nome||'',inicio:p.inicio||'',fim:endOf(p),
    etapas:(p.etapas||[]).map(s=>({id:s.id,nome:s.nome||'',ini:s.ini||'',fim:s.fim||'',done:!!s.done,
      sub:(s.sub||[]).map(x=>({id:x.id,nome:x.nome||'',ini:x.ini||'',fim:x.fim||'',done:!!x.done}))})),
    links:{miro:p.links?.miro||'',proposta:p.links?.proposta||'',contrato:p.links?.contrato||'',grupo:p.links?.grupo||''},
    kickoff:(Array.isArray(p.kickoff)?p.kickoff:[]).map(k=>({id:k.id,text:k.text||'',done:!!k.done,
      sub:(Array.isArray(k.sub)?k.sub:[]).map(y=>({id:y.id,text:y.text||'',done:!!y.done}))})),
    recessos:(p.recessos||[]).map(r=>({ini:r.ini||'',fim:r.fim||'',nome:r.nome||''})),
    objetivo:p.objetivo||'',logo:((clientes[p.clienteId]||{}).logo)||p.logo||'',remind:{...DEFAULT_CFG,...cfg},atualizadoEm:nowIso()};
}
function mirrorIds(p){ const ids=[]; if(p.publicToken) ids.push(p.publicToken); if(p.publicSlug&&SLUG_RE.test(p.publicSlug)) ids.push(slugDoc(p.publicSlug)); return ids; }
function makeSlug(id,p){
  const base=slugify(p.cliente)+'/'+slugify(p.nome);
  let s=base, n=2;
  while(Object.entries(P).some(([k,x])=>k!==id&&x.publicSlug===s)) s=base+'-'+(n++);
  return s;
}
function put(id,data){
  data={...data,updatedAt:nowIso()}; P[id]=data; render();
  if(!pdb){ saveLocal(); return writing; }
  writing=writing.then(()=>{
    const b=pdb.batch();
    b.set(pdb.collection('projetos').doc(id),data);
    mirrorIds(data).forEach(k=>b.set(pdb.collection('projetosPublic').doc(k),mirrorOf(data)));
    return b.commit();
  }).catch(()=>toast('Não foi possível salvar. Tente de novo.'));
  return writing;
}
function del(id){
  const p=P[id]; delete P[id]; render();
  if(!pdb){ saveLocal(); return; }
  writing=writing.then(()=>{
    const b=pdb.batch(); b.delete(pdb.collection('projetos').doc(id));
    if(p) mirrorIds(p).forEach(k=>b.delete(pdb.collection('projetosPublic').doc(k)));
    return b.commit();
  }).catch(()=>toast('Não foi possível excluir.'));
}
function putCfg(next){
  cfg={...DEFAULT_CFG,...next}; render();
  if(!pdb){ saveLocal(); return; }
  writing=writing.then(()=>{
    const b=pdb.batch(); b.set(pdb.doc('meta/projetos'),cfg);
    Object.values(P).forEach(p=>{ mirrorIds(p).forEach(k=>b.set(pdb.collection('projetosPublic').doc(k),mirrorOf(p))); });
    return b.commit();
  }).catch(()=>toast('Não foi possível salvar os links.'));
}

/* Lê a lista de etapas colada da proposta. Aceita duração na linha ("Imersão — 2 semanas"). */
function parseStages(txt,inicio,fim){
  const lines=String(txt||'').split(/\r?\n/)
    .map(l=>l.replace(/^\s*(?:[-–—•*·▪●◦]+|\d+\s*[.)º°:-]|etapa\s+\d+\s*[:.-])\s*/i,'').trim())
    .filter(l=>l.length>1);
  const items=lines.map(l=>{
    const m=l.match(/(\d+(?:[.,]\d+)?)\s*(dias?\s+[úu]teis|dias?|semanas?|sem\b\.?|meses|m[eê]s)/i);
    if(!m) return {nome:l,days:null};
    const n=parseFloat(m[1].replace(',','.')), u=m[2].toLowerCase();
    const days=Math.max(1,Math.round(/^sem/.test(u)?n*7:/^m/.test(u)?n*30:/[úu]teis/.test(u)?n*7/5:n));
    const nome=(l.slice(0,m.index)+l.slice(m.index+m[0].length)).replace(/\(\s*\)|\[\s*\]/g,'').replace(/^[\s:–—|,·-]+|[\s:–—|,·(-]+$/g,'').trim();
    return {nome:nome||l,days};
  });
  const start=inicio||todayStr();
  const anyDays=items.some(x=>x.days);
  let cursor=start;
  return items.map((x,i)=>{
    let ini,end;
    if(anyDays){ ini=cursor; end=addDays(cursor,(x.days||7)-1); cursor=addDays(end,1); }
    else if(fim&&fim>start){
      const tot=diffDays(start,fim)+1, per=tot/items.length;
      ini=addDays(start,Math.round(i*per)); end=addDays(start,Math.max(Math.round(i*per),Math.round((i+1)*per)-1));
    }else{ ini=addDays(start,i*7); end=addDays(ini,6); }
    return {id:'e'+newId().slice(1),nome:x.nome,ini,fim:end,done:false};
  });
}

/* ---------- telas ---------- */
const sortStart=(a,b)=>(b[1].inicio||'')<(a[1].inicio||'')?-1:(b[1].inicio||'')>(a[1].inicio||'')?1:0;
function card(id,p){
  const st=p.etapas||[], done=st.filter(s=>s.done).length, today=todayStr();
  const cur=st.find(s=>!s.done);
  const late=st.some(s=>stageState(s,today)==='late');
  return h('button',{type:'button',class:'pj-card',onclick:()=>{ location.hash='#projetos/'+id; }},
    h('div',null,h('span',{class:'pj-label'},p.cliente||'Sem cliente'),h('strong',{class:'pj-card-name'},p.nome||'Sem nome')),
    h('div',{class:'pj-card-mid'},ring(progressOf(p),true),
      h('div',{class:'pj-card-info'},h('span',null,done+' de '+st.length+' etapas'),
        h('small',null,!st.length?'Sem etapas cadastradas':cur?'Agora: '+cur.nome:'Todas concluídas'))),
    h('div',{class:'pj-card-foot'},h('span',{html:IC.cal,style:'display:flex'}),'Início '+fmtDate(p.inicio),
      late?h('span',{class:'pj-tag late'},'Etapa atrasada'):null));
}
function viewList(){
  const all=Object.entries(P).sort(sortStart);
  const act=all.filter(([,p])=>p.status!=='inativo'), ina=all.filter(([,p])=>p.status==='inativo');
  const wrap=h('div',{class:'pj-list fill'});
  wrap.append(act.length?h('div',{class:'pj-cards'},act.map(([id,p])=>card(id,p)))
    :h('div',{class:'ed-empty'},'Nenhum projeto ativo. Crie o primeiro em "Novo projeto".'));
  if(ina.length){
    let open=false; try{ open=localStorage.getItem('remind-pj-inativos')==='1'; }catch(e){}
    const d=h('details',{class:'pj-inactive',open:open?'open':null},
      h('summary',null,h('span',{class:'chev',html:IC.chev}),'Inativos',h('span',{class:'n'},ina.length)),
      h('div',{class:'pj-irow head'},h('span',null,'Cliente'),h('span',null,'Projeto'),h('span',null,'Progresso'),h('span',null,'Início'),h('span',null,'Final')),
      ina.map(([id,p])=>h('button',{type:'button',class:'pj-irow',onclick:()=>{ location.hash='#projetos/'+id; }},
        h('span',{class:'c'},p.cliente||'—'),h('span',{class:'nm'},p.nome||'Sem nome'),
        h('span',null,Math.round(progressOf(p)*100)+'%'),h('span',null,fmtDate(p.inicio)),h('span',null,fmtDate(endOf(p))))));
    d.addEventListener('toggle',()=>{ try{ localStorage.setItem('remind-pj-inativos',d.open?'1':'0'); }catch(e){} });
    wrap.append(d);
  }
  return wrap;
}

function render(){
  const nc=document.getElementById('nav-count-pj');
  if(nc){ const n=Object.values(P).filter(p=>p.status!=='inativo').length; nc.textContent=n||''; }
  if(!loaded) return;
  const root=document.getElementById('pj-root'), act=document.getElementById('pj-actions'), back=document.getElementById('pj-back');
  const B=(label,cls,fn,icon)=>h('button',{type:'button',class:'btn '+(cls||''),onclick:fn},icon?h('span',{html:icon,'aria-hidden':'true',style:'display:flex'}):null,label);
  const keep=root.scrollTop;
  if(route){
    const p=P[route];
    if(!p){
      if(fromServer||!pdb){ toast('Projeto não encontrado'); location.hash='#projetos'; }
      return;
    }
    back.hidden=false;
    act.replaceChildren(
      B('Página do cliente','',shareClient,IC.link),
      B(p.status==='inativo'?'Reativar':'Marcar inativo','',toggleActive),
      B('Editar projeto','btn-primary',()=>openM('info',route)));
    root.replaceChildren(page(p,cfg,{editable:true,
      onKickoff:list=>{ const q=P[route]; if(q) put(route,{...q,kickoff:list}); },onToggle:toggleStage,onToggleSub:toggleSubStage,onEditStages:()=>openM('etapas',route),onEditInfo:()=>openM('info',route),onEditRemind:()=>openM('remind')}));
    if(p.status==='inativo') root.firstChild.prepend(h('div',{class:'banner travado'},h('strong',null,'Projeto inativo'),h('p',null,'Ele fica na lista de inativos. Use "Reativar" para voltar aos ativos.')));
  }else{
    back.hidden=true;
    act.replaceChildren(B('Links da Remind','',()=>openM('remind')),B('Novo projeto','btn-primary',()=>openM('info','new'),A.ICON.plus));
    root.replaceChildren(viewList());
  }
  root.scrollTop=keep;
}

/* ---------- ações ---------- */
function toggleStage(sid){
  const p=P[route]; if(!p) return;
  const etapas=(p.etapas||[]).map(s=>s.id===sid?{...s,done:!s.done,doneAt:s.done?null:nowIso()}:s);
  put(route,{...p,etapas});
}
function toggleSubStage(sid,xid){
  const p=P[route]; if(!p) return;
  const etapas=(p.etapas||[]).map(s=>s.id!==sid?s:{...s,sub:(s.sub||[]).map(x=>x.id===xid?{...x,done:!x.done,doneAt:x.done?null:nowIso()}:x)});
  put(route,{...p,etapas});
}
function toggleActive(){
  const p=P[route]; if(!p) return;
  const ina=p.status==='inativo';
  put(route,{...p,status:ina?'ativo':'inativo'});
  toast(ina?'Projeto reativado':'Projeto marcado como inativo');
}
function clientLink(slug){ return new URL('/'+slug,location.href).href; }
function shareClient(){
  const p=P[route]; if(!p) return;
  if(!pdb){ toast('A página do cliente só funciona com o sistema online'); return; }
  let next=p;
  if(!next.publicToken) next={...next,publicToken:token()};
  if(!next.publicSlug) next={...next,publicSlug:makeSlug(route,next)};
  if(next!==p) put(route,next);
  const url=clientLink(next.publicSlug);
  const done=()=>toast('Link da página do cliente copiado');
  (navigator.clipboard?navigator.clipboard.writeText(url):Promise.reject()).then(done,()=>{ prompt('Copie o link da página do cliente:',url); });
}

/* ---------- modais ---------- */
function openM(type,id){
  if(type==='info'){
    const p=id==='new'?null:P[id];
    const rec=p&&p.receitaId&&A.fin?A.fin.receita(p.receitaId):null;
    const fin=rec?{valor:String(rec.total||''),parcelas:String(rec.n||1),primeiro:rec.first||''}:{valor:'',parcelas:'1',primeiro:''};
    M={type,id,draft:p?{...fin,objetivo:p.objetivo||'',nome:p.nome||'',cliente:p.cliente||'',clienteId:p.clienteId||'',inicio:p.inicio||'',fim:p.fim||'',status:p.status||'ativo',
        miro:p.links?.miro||'',proposta:p.links?.proposta||'',contrato:p.links?.contrato||'',grupo:p.links?.grupo||''}
      :{...fin,objetivo:'',nome:'',cliente:'',clienteId:'',inicio:todayStr(),fim:'',status:'ativo',miro:'',proposta:'',contrato:'',grupo:'',etapasTxt:''}};
  }else if(type==='etapas'){
    M={type,id,draft:{recessos:(P[id].recessos||[]).map(r=>({...r})),rows:(P[id].etapas||[]).map(s=>({...s,sub:(s.sub||[]).map(x=>({...x}))})),paste:'',pasteOpen:!(P[id].etapas||[]).length}};
  }else{
    M={type:'remind',draft:{...DEFAULT_CFG,...cfg}};
  }
  renderM(true);
}
/* Arrastar para reordenar as etapas no "Editar etapas" (ou setas ↑ ↓ com a alça em foco). */
/* Recessos e feriados do projeto (dias apagados no cronograma). */
function recessSection(d,p){
  const list=d.recessos||(d.recessos=[]);
  const rows=list.map((r,i)=>{
    const a=h('input',{class:'input',type:'date',value:r.ini||'','aria-label':'Início do recesso '+(i+1)}); a.addEventListener('input',()=>{ r.ini=a.value; if(!r.fim||r.fim<r.ini){ r.fim=r.ini; b.value=r.ini; } });
    const b=h('input',{class:'input',type:'date',value:r.fim||'','aria-label':'Fim do recesso '+(i+1)}); b.addEventListener('input',()=>{ r.fim=b.value; });
    const n=h('input',{class:'input',value:r.nome||'',placeholder:'Ex.: Natal, recesso de fim de ano','aria-label':'Descrição do recesso '+(i+1)}); n.addEventListener('input',()=>{ r.nome=n.value; });
    return h('div',{class:'pj-rrow'},a,b,n,h('button',{type:'button',class:'icon-btn','aria-label':'Remover recesso '+(i+1),title:'Remover',html:IC.x,onclick:()=>{ list.splice(i,1); renderM(); }}));
  });
  return h('div',{class:'subpanel pj-recess'},
    h('div',{class:'desc-head'},h('span',{class:'sec-label'},'Recessos e feriados'+(list.length?' ('+list.length+')':'')),
      h('button',{type:'button',class:'btn-mini',onclick:()=>{ const base=p.inicio&&p.inicio>todayStr()?p.inicio:todayStr(); list.push({id:'r'+newId().slice(1),ini:base,fim:base,nome:''}); renderM();
        const ins=document.querySelectorAll('.pj-rrow input[type=date]'); const el=ins[ins.length-2]; if(el) el.focus(); }},'+ Recesso/feriado')),
    rows.length?h('div',{class:'pj-rrows'},h('div',{class:'pj-rrow head'},h('span',null,'De'),h('span',null,'Até'),h('span',null,'Descrição'),h('span')),rows)
      :h('p',{class:'m-note'},'Dias sem trabalho (feriados, recesso de fim de ano…) ficam apagados no cronograma.'));
}
function moveStage(d,from,to){
  if(from===to||from<0||to<0||from>=d.rows.length) return false;
  const [it]=d.rows.splice(from,1); d.rows.splice(Math.min(to,d.rows.length),0,it); return true;
}
function stageGrip(d,i){
  const b=h('button',{type:'button',class:'pj-kick-grip',id:'pm-grip-'+i,title:'Arraste para reorganizar',
    'aria-label':'Mover etapa '+(i+1)+'. Arraste ou use as setas para cima e para baixo',html:IC.grip});
  let st=null;
  const clear=()=>document.querySelectorAll('.pj-erow.drop-before,.pj-erow.drop-after').forEach(x=>x.classList.remove('drop-before','drop-after'));
  b.addEventListener('pointerdown',e=>{ if(e.button!==0) return; e.preventDefault(); st={x:e.clientX,y:e.clientY,on:false,t:null}; b.setPointerCapture(e.pointerId); });
  b.addEventListener('pointermove',e=>{
    if(!st) return;
    if(!st.on){ if(Math.abs(e.clientY-st.y)<4&&Math.abs(e.clientX-st.x)<4) return; st.on=true; b.closest('.pj-erow').classList.add('dragging'); document.body.classList.add('pj-dragging'); }
    const el=document.elementFromPoint(e.clientX,e.clientY), rw=el&&el.closest('.pj-erow[data-i]');
    if(!rw){ clear(); st.t=null; return; }
    const rc=rw.getBoundingClientRect(), cls=e.clientY>rc.top+rc.height/2?'drop-after':'drop-before';
    if(!rw.classList.contains(cls)){ clear(); rw.classList.add(cls); }
    st.t={i:+rw.dataset.i,after:cls==='drop-after'};
  });
  const end=drop=>{
    if(!st) return; const t=st.t, on=st.on; st=null; clear(); document.body.classList.remove('pj-dragging');
    const rw=b.closest('.pj-erow'); if(rw) rw.classList.remove('dragging');
    if(!drop||!on||!t) return;
    let to=t.i+(t.after?1:0); if(to>i) to--;
    if(moveStage(d,i,to)) renderM();
  };
  b.addEventListener('pointerup',()=>end(true));
  b.addEventListener('pointercancel',()=>end(false));
  b.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&st){ e.stopPropagation(); end(false); return; }
    if(e.key!=='ArrowUp'&&e.key!=='ArrowDown') return;
    e.preventDefault(); const to=i+(e.key==='ArrowUp'?-1:1);
    if(to<0||to>=d.rows.length) return;
    moveStage(d,i,to); renderM(); const g=document.getElementById('pm-grip-'+to); if(g) g.focus();
  });
  return b;
}
function closeM(){ M=null; document.getElementById('modal-root').replaceChildren(); }
function inp(obj,key,attrs){
  const el=h('input',{class:'input',id:'pm-'+key,value:obj[key]==null?'':obj[key],...(attrs||{})});
  el.addEventListener('input',()=>{ obj[key]=el.value; });
  return el;
}
const F=(label,key,el,cls)=>h('div',{class:'field'+(cls?' '+cls:'')},h('label',{for:'pm-'+key},label),el);
function renderM(fresh){
  if(!M) return;
  const d=M.draft; let title, body, foot;
  if(M.type==='info'){
    const isNew=M.id==='new';
    title=h('input',{class:'m-title',id:'pm-nome',value:d.nome,placeholder:'Nome do projeto','aria-label':'Nome do projeto'});
    title.addEventListener('input',()=>{ d.nome=title.value; });
    // Cliente vem da lista do módulo Cadastro.
    const opts=Object.entries(clientes).map(([id,c])=>[id,c.nome||c.razao||'Sem nome']).sort((a,b)=>a[1].localeCompare(b[1],'pt-BR'));
    if(d.clienteId&&!clientes[d.clienteId]) d.clienteId='';
    if(!d.clienteId&&d.cliente){ const m=clientIdOf(d.cliente); if(m) d.clienteId=m; }
    const clSel=h('select',{class:'input',id:'pm-cliente'},
      h('option',{value:''},opts.length?'Escolha o cliente':'Nenhum cliente cadastrado'),
      !d.clienteId&&d.cliente?h('option',{value:'__old',selected:'selected'},d.cliente+' (fora da lista)'):null,
      opts.map(([id,n])=>h('option',{value:id,selected:id===d.clienteId?'selected':null},n)),
      h('option',{value:'__new'},'+ Cadastrar novo cliente…'));
    clSel.addEventListener('change',()=>{
      if(clSel.value==='__new'){ closeM(); A.openCliente&&A.openCliente(); toast('Cadastre o cliente e depois volte para criar o projeto'); return; }
      if(clSel.value==='__old') return;
      d.clienteId=clSel.value; d.cliente=clSel.value?opts.find(o=>o[0]===clSel.value)[1]:'';
    });
    let propIn=null, propBox=null;
    if(isNew){
      propIn=inp(d,'proposta',{type:'url',placeholder:'https://proposta.rmnd.com.br/cliente/proposta-1/'});
      propBox=h('div',{class:'pj-prop',id:'pm-prop'});
      let tm=null;
      const go=()=>{ clearTimeout(tm); tm=setTimeout(()=>importProposal(d),350); };
      propIn.addEventListener('input',go); propIn.addEventListener('change',go);
    }
    body=h('div',{class:'m-body'},
      isNew?h('div',{class:'field'},h('label',{for:'pm-proposta'},'Link da proposta'),propIn,propBox):null,
      h('div',{class:'fields two'},
        F('Cliente','cliente',clSel),
        isNew?F('Data de início','inicio',(()=>{ const el=inp(d,'inicio',{type:'date'}); el.addEventListener('input',()=>paintProp(d)); return el; })())
          :F('Situação','status',(()=>{ const s=h('select',{class:'input',id:'pm-status'},
              h('option',{value:'ativo',selected:d.status!=='inativo'?'selected':null},'Ativo'),
              h('option',{value:'inativo',selected:d.status==='inativo'?'selected':null},'Inativo'));
              s.addEventListener('change',()=>{ d.status=s.value; }); return s; })())),
      isNew?F('Data final estimada','fim',inp(d,'fim',{type:'date'}))
        :h('div',{class:'fields two'},
          F('Data de início','inicio',inp(d,'inicio',{type:'date'})),
          (()=>{ const auto=stagesEnd(P[M.id]||{});
            if(!auto) return F('Data final estimada','fim',inp(d,'fim',{type:'date'}));
            return h('div',{class:'field'},h('label',{for:'pm-fim'},'Data final estimada'),
              h('input',{class:'input',type:'date',id:'pm-fim',value:auto,disabled:'disabled'}),
              h('span',{class:'m-note'},'Último dia do cronograma. Muda pelo "Editar etapas".')); })()),
      isNew?h('div',{class:'field',id:'pm-manual',hidden:d.prop&&d.prop.fases.length?'hidden':null},h('label',{for:'pm-etapasTxt'},'Etapas (se a proposta não for lida)'),
        (()=>{ const t=h('textarea',{class:'input',id:'pm-etapasTxt',rows:'7',placeholder:'Cole aqui as etapas da proposta, uma por linha.\nEx.:\nImersão e diagnóstico — 2 semanas\nEstratégia de marca — 3 semanas\nIdentidade visual — 4 semanas'},d.etapasTxt);
          t.addEventListener('input',()=>{ d.etapasTxt=t.value; }); return t; })(),
        h('p',{class:'m-note'},'Se a linha tiver a duração (dias, semanas ou meses), o cronograma é montado em sequência a partir da data de início. Sem duração, as etapas são divididas igualmente até a data final.'))
        :F('Link da proposta','proposta',inp(d,'proposta',{type:'url',placeholder:'https://…'})),
      objField(d,isNew),
      h('div',{class:'fields two'},
        F('Mesa digital (Miro)','miro',inp(d,'miro',{type:'url',placeholder:'https://miro.com/…'})),
        F('Contrato','contrato',inp(d,'contrato',{type:'url',placeholder:'https://…'}))),
      F('Grupo do WhatsApp do projeto','grupo',inp(d,'grupo',{type:'url',placeholder:'https://chat.whatsapp.com/…'})),
      finSection(d,isNew));
    foot=h('div',{class:'m-foot'},
      isNew?null:h('button',{type:'button',class:'link-danger',onclick:doDelete},'Excluir projeto'),
      h('span',{class:'spacer'}),
      h('button',{type:'button',class:'btn btn-primary',onclick:saveInfo},isNew?'Criar projeto':'Salvar'));
  }else if(M.type==='etapas'){
    title=h('h2',{class:'m-title as-text',id:'pm-t'},'Etapas do projeto');
    const rows=h('div',{class:'pj-erows'},
      d.rows.length?h('div',{class:'pj-erow head'},h('span'),h('span',null,'Etapa'),h('span',null,'Início'),h('span',null,'Fim'),h('span')):null,
      d.rows.flatMap((s,i)=>{
        const nm=h('input',{class:'input nm-in',value:s.nome,placeholder:'Nome da etapa','aria-label':'Nome da etapa '+(i+1)}); nm.addEventListener('input',()=>{ s.nome=nm.value; });
        const a=h('input',{class:'input',type:'date',value:s.ini||'','aria-label':'Início da etapa '+(i+1)}); a.addEventListener('input',()=>{ s.ini=a.value; });
        const b=h('input',{class:'input',type:'date',value:s.fim||'','aria-label':'Fim da etapa '+(i+1)}); b.addEventListener('input',()=>{ s.fim=b.value; });
        const subs=s.sub||(s.sub=[]);
        const subRows=subs.map((x,j)=>{
          const sn=h('input',{class:'input nm-in',value:x.nome||'',placeholder:'Nome da subetapa','aria-label':'Nome da subetapa '+(i+1)+'.'+(j+1)}); sn.addEventListener('input',()=>{ x.nome=sn.value; });
          const sa=h('input',{class:'input',type:'date',value:x.ini||'','aria-label':'Início da subetapa '+(i+1)+'.'+(j+1)}); sa.addEventListener('input',()=>{ x.ini=sa.value; });
          const sb=h('input',{class:'input',type:'date',value:x.fim||'','aria-label':'Fim da subetapa '+(i+1)+'.'+(j+1)}); sb.addEventListener('input',()=>{ x.fim=sb.value; });
          return h('div',{class:'pj-erow sub'},h('span',{class:'pj-erow-n'},(i+1)+'.'+(j+1)),sn,sa,sb,h('div',{class:'pj-erow-act'},
            h('button',{type:'button',class:'icon-btn','aria-label':'Remover subetapa '+(i+1)+'.'+(j+1),title:'Remover',html:IC.x,onclick:()=>{ subs.splice(j,1); renderM(); }})));
        });
        const addSub=()=>{ subs.push({id:'s'+newId().slice(1),nome:'',ini:s.ini||'',fim:s.fim||'',done:false}); renderM();
          const ins=document.querySelectorAll('.pj-erow[data-i="'+i+'"] ~ .pj-erow.sub .nm-in'); const el=ins[subs.length-1]; if(el) el.focus(); };
        return [h('div',{class:'pj-erow','data-i':i},stageGrip(d,i),nm,a,b,h('div',{class:'pj-erow-act'},
          h('button',{type:'button',class:'icon-btn','aria-label':'Adicionar subetapa à etapa '+(i+1),title:'Adicionar subetapa',html:IC.plus,onclick:addSub}),
          h('button',{type:'button',class:'icon-btn','aria-label':'Remover etapa',title:'Remover',html:IC.x,onclick:()=>{ if(subs.length&&!confirm('Remover a etapa e as subetapas dela?')) return; d.rows.splice(i,1); renderM(); }}))),
          ...subRows];
      }));
    const p=P[M.id]||{};
    const paste=d.pasteOpen?h('div',{class:'subpanel'},
      h('label',{class:'sec-label',for:'pm-paste'},'Colar etapas da proposta'),
      (()=>{ const t=h('textarea',{class:'input',id:'pm-paste',rows:'6',placeholder:'Uma etapa por linha. Pode incluir a duração: "Identidade visual — 4 semanas".'},d.paste); t.addEventListener('input',()=>{ d.paste=t.value; }); return t; })(),
      h('div',{class:'row'},
        d.rows.length?h('button',{type:'button',class:'btn',onclick:()=>{ addParsed(p,false); }},'Adicionar ao fim'):null,
        h('button',{type:'button',class:'btn btn-primary',onclick:()=>{ addParsed(p,true); }},d.rows.length?'Substituir etapas':'Montar etapas'))):null;
    body=h('div',{class:'m-body'},rows,
      h('div',{class:'ed-actions'},
        h('button',{type:'button',class:'btn',onclick:()=>{ const last=d.rows[d.rows.length-1]; const ini=last&&last.fim?addDays(last.fim,1):(p.inicio||todayStr()); d.rows.push({id:'e'+newId().slice(1),nome:'',ini,fim:addDays(ini,6),done:false}); renderM(); const ins=document.querySelectorAll('.pj-erow .nm-in'); if(ins.length) ins[ins.length-1].focus(); }},h('span',{html:IC.plus,style:'display:flex'}),'Adicionar etapa'),
        d.pasteOpen?null:h('button',{type:'button',class:'btn',onclick:()=>{ d.pasteOpen=true; renderM(); document.getElementById('pm-paste')?.focus(); }},'Colar da proposta'),
        p.links?.proposta?h('button',{type:'button',class:'btn',onclick:importIntoStages},'Importar da proposta'):null,
        p.links?.proposta?h('a',{class:'btn-mini',href:safeUrl(p.links.proposta),target:'_blank',rel:'noopener noreferrer'},'Abrir proposta'):null),
      paste,recessSection(d,p));
    foot=h('div',{class:'m-foot'},h('span',{class:'spacer'}),h('button',{type:'button',class:'btn btn-primary',onclick:saveStages},'Salvar etapas'));
  }else{
    title=h('h2',{class:'m-title as-text',id:'pm-t'},'Links da Remind');
    body=h('div',{class:'m-body'},
      h('p',{class:'m-note'},'Estes links aparecem em todos os projetos, inclusive na página do cliente.'),
      h('div',{class:'fields two'},
        F('WhatsApp da Vick','waVick',inp(d,'waVick',{type:'tel',placeholder:'(11) 99999-9999'})),
        F('WhatsApp do Danilo','waDan',inp(d,'waDan',{type:'tel',placeholder:'(11) 99999-9999'}))),
      h('div',{class:'fields two'},
        F('WhatsApp da Remind (usado se o pessoal estiver vazio)','whatsapp',inp(d,'whatsapp',{type:'tel',placeholder:'(11) 99999-9999'})),
        F('Site','site',inp(d,'site',{type:'url',placeholder:'https://rmnd.com.br'}))),
      h('div',{class:'fields two'},
        F('Biblioteca REMIND','biblioteca',inp(d,'biblioteca',{type:'url',placeholder:'https://…'})),
        F('Instagram','insta',inp(d,'insta',{placeholder:'@remind ou https://instagram.com/…'}))),
      F('Playlist no Spotify','playlist',inp(d,'playlist',{type:'url',placeholder:'https://open.spotify.com/playlist/…'})),
      h('p',{class:'m-note'},'E-mails de contato fixos: '+EMAILS.join(', ')+'.'));
    foot=h('div',{class:'m-foot'},h('span',{class:'spacer'}),h('button',{type:'button',class:'btn btn-primary',onclick:saveRemind},'Salvar'));
  }
  const modal=h('div',{class:'modal',role:'dialog','aria-modal':'true','aria-labelledby':M.type==='info'?'pm-nome':'pm-t'},
    h('div',{class:'m-head'},title,h('button',{type:'button',class:'icon-btn','aria-label':'Fechar',html:A.ICON.x,onclick:closeM})),
    body,foot);
  const ov=h('div',{class:'overlay',onclick:e=>{ if(e.target===ov) closeM(); }},modal);
  document.getElementById('modal-root').replaceChildren(ov);
  if(M.type==='info'&&M.id==='new'){ paintProp(M.draft); if(fresh) document.getElementById('pm-proposta').focus(); }
}
/* ---------- objetivo do projeto (resumo tirado da proposta) ---------- */
function objField(d,isNew){
  const t=h('textarea',{class:'input',id:'pm-objetivo',rows:'3',maxlength:'400',placeholder:'Em uma ou duas frases, o que o projeto quer alcançar.'},d.objetivo||'');
  t.addEventListener('input',()=>{ d.objetivo=t.value; });
  const pull=!isNew&&(d.proposta||'').trim()?h('button',{type:'button',class:'btn-mini',onclick:async e=>{
    const b=e.currentTarget; b.disabled=true; b.textContent='Lendo…';
    try{ const pr=await readProposal(d.proposta); if(pr.objetivo){ d.objetivo=pr.objetivo; t.value=pr.objetivo; toast('Objetivo puxado da proposta'); } else toast('A proposta não tem o texto do projeto'); }
    catch(x){ toast('Não consegui ler a proposta'); }
    b.disabled=false; b.textContent='Puxar da proposta';
  }},'Puxar da proposta'):null;
  return h('div',{class:'field'},
    h('div',{class:'desc-head'},h('label',{for:'pm-objetivo'},'Objetivo do projeto'),pull),
    t,
    h('p',{class:'m-note'},isNew?'Preenchido com o resumo da proposta, quando o link é lido. Aparece no topo da página do projeto e na do cliente.':'Aparece no topo da página do projeto e na do cliente.'));
}
// Primeira frase do texto "O projeto" da proposta, sem o "O projeto tem como objetivo".
function summarizeObj(list){
  let t=cleanTxt([].concat(list||[])[0]||''); if(!t) return '';
  const m=t.match(/^.*?[.!?](?=\s+[A-ZÀ-Ú]|$)/); if(m) t=m[0];
  t=t.replace(/^(o|este|esse|nosso)\s+projeto\s+(tem|ter[áa])\s+(como\s+)?(objetivo|prop[óo]sito|meta)\s+(de\s+|que\s+)?/i,'');
  t=t.charAt(0).toUpperCase()+t.slice(1);
  if(t.length>400) t=t.slice(0,397).replace(/\s+\S*$/,'')+'…';
  return t;
}
/* ---------- leitura da proposta (proposta.rmnd.com.br) ----------
   A proposta guarda os dados num objeto "var PROPOSTA = {...}" dentro da página.
   Aqui ele é lido como dado (sem executar o código da página). */
function parseLiteral(src,start){
  let i=start;
  const fail=()=>{ throw new Error('formato'); };
  function ws(){
    for(;;){
      while(i<src.length&&/\s/.test(src[i])) i++;
      if(src.startsWith('//',i)){ while(i<src.length&&src[i]!=='\n') i++; }
      else if(src.startsWith('/*',i)){ const e=src.indexOf('*/',i+2); i=e<0?src.length:e+2; }
      else return;
    }
  }
  function str(){
    const q=src[i++]; let s='';
    while(i<src.length&&src[i]!==q){
      if(src[i]==='\\'){
        const e=src[i+1]; i+=2;
        if(e==='u'){ s+=String.fromCharCode(parseInt(src.substr(i,4),16)); i+=4; }
        else s+=e==='n'?'\n':e==='t'?'\t':e;
      }else s+=src[i++];
    }
    i++; return s;
  }
  function val(){
    ws(); const c=src[i];
    if(c==='{'){
      i++; const o={};
      for(;;){
        ws(); if(src[i]==='}'){ i++; return o; }
        let k;
        if(src[i]==='"'||src[i]==="'") k=str();
        else{ const m=/^[A-Za-z_$][\w$]*/.exec(src.slice(i,i+80)); if(!m) fail(); k=m[0]; i+=k.length; }
        ws(); if(src[i]!==':') fail(); i++;
        o[k]=val(); ws();
        if(src[i]===','){ i++; continue; }
        if(src[i]==='}'){ i++; return o; }
        fail();
      }
    }
    if(c==='['){
      i++; const a=[];
      for(;;){
        ws(); if(src[i]===']'){ i++; return a; }
        a.push(val()); ws();
        if(src[i]===','){ i++; continue; }
        if(src[i]===']'){ i++; return a; }
        fail();
      }
    }
    if(c==='"'||c==="'") return str();
    const m=/^(-?\d+(?:\.\d+)?|true|false|null)/.exec(src.slice(i,i+40));
    if(m){ i+=m[0].length; return JSON.parse(m[0]); }
    fail();
  }
  return val();
}
const cleanTxt=s=>{ const t=document.createElement('textarea'); t.innerHTML=String(s==null?'':s).replace(/<br\s*\/?>/gi,' ').replace(/<[^>]*>/g,''); return t.value.replace(/\s+/g,' ').trim(); };
const norm=s=>String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
async function readProposal(url){
  let u=safeUrl(url); if(!u) throw new Error('link');
  if(!/\.html?$/i.test(new URL(u).pathname)&&!u.endsWith('/')) u+='/';
  const r=await fetch(u,{cache:'no-store'}); if(!r.ok) throw new Error('http');
  const html=await r.text();
  const m=/PROPOSTA\s*=\s*\{/.exec(html); if(!m) throw new Error('formato');
  const P0=parseLiteral(html,m.index+m[0].length-1);
  let social=null; const s=/SOCIAL\s*=\s*\[/.exec(html);
  if(s){ try{ social=parseLiteral(html,s.index+s[0].length-1); }catch(e){} }
  const fases=((P0.prazos&&P0.prazos.fases)||[]).map(f=>{ const a=Math.max(1,parseInt(f.inicio)||1); return {nome:cleanTxt(f.nome),ini:a,fim:Math.max(a,parseInt(f.fim)||a)}; }).filter(f=>f.nome);
  const semanas=parseInt(P0.prazos&&P0.prazos.semanas)||Math.max(0,...fases.map(f=>f.fim));
  const money=v=>{ const x=String(v||'').match(/\d[\d.]*(?:,\d+)?/); return x?+x[0].replace(/\./g,'').replace(',','.'):0; };
  const inv=P0.investimento||{};
  const pc=String(inv.parcelado||''); let parcelas=1, mm;
  if((mm=pc.match(/(\d+)\s*\+\s*(\d+)\s*x/i))) parcelas=+mm[1]+(+mm[2]);
  else if((mm=pc.match(/(\d+)\s*x/i))) parcelas=+mm[1];
  const escopo=[].concat(P0.escopoFases||[]).map(n=>P0.fases&&P0.fases[n-1]&&cleanTxt(P0.fases[n-1].nome)).filter(Boolean);
  return {cliente:cleanTxt(P0.cliente),fases,semanas,valor:money(inv.avista),parcelas,parceladoTxt:cleanTxt(inv.parcelado),avistaTxt:cleanTxt(inv.avista),
    objetivo:summarizeObj(P0.projeto),nomeSug:escopo.join(' + '),social:Array.isArray(social)?social:null};
}
// Semana 1 começa na data de início. Se o início é segunda, a semana termina na sexta.
function weekEnd(start,w){ return addDays(start,w*7-(parseD(start).getDay()===1?3:1)); }
function propStages(prop,start){ return prop.fases.map(f=>({id:'e'+newId().slice(1),nome:f.nome,ini:addDays(start,(f.ini-1)*7),fim:weekEnd(start,f.fim),done:false})); }
function propEnd(prop,start){ return prop.semanas?weekEnd(start,prop.semanas):''; }
// Links da Remind que vêm na proposta preenchem os que ainda estão vazios.
function adoptSocial(list){
  const by=k=>(list.find(x=>x&&x.k===k)||{}).href||'';
  const next={...cfg}; let ch=false;
  const fill=(key,v)=>{ if(v&&!next[key]){ next[key]=v; ch=true; } };
  const wa=by('wa').match(/wa\.me\/(\d+)/); fill('whatsapp',wa?wa[1]:'');
  fill('playlist',by('sp')); fill('biblioteca',by('bi')); fill('insta',by('ig'));
  if(ch) putCfg(next);
}
function paintProp(d){
  const box=document.getElementById('pm-prop'); if(!box) return;
  const manual=document.getElementById('pm-manual');
  const st=d.propState;
  if(!st){ box.replaceChildren(h('p',{class:'m-note'},'Cole o link: as etapas, o prazo e o investimento são lidos da proposta.')); if(manual) manual.hidden=false; return; }
  if(st==='loading'){ box.replaceChildren(h('p',{class:'m-note'},'Lendo a proposta…')); return; }
  if(st!=='ok'){
    box.replaceChildren(h('p',{class:'m-note err'},{link:'Esse link não parece válido.',http:'Não consegui abrir essa proposta. Confira o link.',formato:'Não encontrei as etapas nesse link. Use a lista manual abaixo.'}[st]||'Não consegui ler a proposta. Use a lista manual abaixo.'));
    if(manual) manual.hidden=false; return;
  }
  const p=d.prop, start=d.inicio||todayStr();
  const stages=propStages(p,start);
  const end=propEnd(p,start)||(stages.length?stages[stages.length-1].fim:'');
  if(end&&(!d.fim||d.fim===d.fimAuto)){ d.fim=end; d.fimAuto=end; const el=document.getElementById('pm-fim'); if(el) el.value=end; }
  if(d.primAuto&&d.primeiro===d.primAuto&&d.primeiro!==start){ d.primeiro=d.primAuto=start; const el=document.getElementById('pm-primeiro'); if(el){ el.value=start; el.dispatchEvent(new Event('input')); } }
  if(manual) manual.hidden=!!stages.length;
  box.replaceChildren(
    h('p',{class:'pj-prop-ok'},h('span',{html:IC.check,style:'display:flex'}),
      'Proposta lida: '+stages.length+(stages.length===1?' etapa':' etapas')+(p.semanas?' em '+p.semanas+' semanas':'')+(p.valor?' · investimento '+(p.avistaTxt||brl(p.valor))+(p.parcelas>1?' em '+p.parcelas+'x':''):'')),
    stages.length?h('ol',{class:'pj-prop-list'},stages.map((s,i)=>h('li',null,h('span',null,s.nome),
      h('small',null,'Sem. '+(p.fases[i].ini===p.fases[i].fim?p.fases[i].ini:p.fases[i].ini+'–'+p.fases[i].fim)+' · '+fmtShort(s.ini)+' a '+fmtShort(s.fim))))):null,
    h('p',{class:'m-note'},'As datas partem da data de início'+(p.semanas?' e o final estimado fica em '+fmtDate(propEnd(p,start)):'')+'. Dá para ajustar depois em "Editar etapas".'));
}
async function importProposal(d){
  const url=(d.proposta||'').trim();
  if(!url){ d.prop=null; d.propState=null; paintProp(d); return; }
  if(url===d.propUrl&&d.propState==='ok') return;
  d.propUrl=url; d.propState='loading'; paintProp(d);
  let prop;
  try{ prop=await readProposal(url); }
  catch(e){ if(d.propUrl!==url) return; d.prop=null; d.propState=e&&['link','http','formato'].includes(e.message)?e.message:'http'; paintProp(d); return; }
  if(d.propUrl!==url||!M||M.draft!==d) return;
  d.prop=prop; d.propState='ok';
  // Preenche o que estiver vazio no formulário.
  const setF=(k,v)=>{ if(v==null||v==='') return; d[k]=String(v); const el=document.getElementById('pm-'+k); if(el){ el.value=String(v); el.dispatchEvent(new Event('input')); } };
  if(!d.nome.trim()&&prop.nomeSug) setF('nome',prop.nomeSug);
  if(!(d.objetivo||'').trim()&&prop.objetivo) setF('objetivo',prop.objetivo);
  if(!(+d.valor>0)&&prop.valor){ setF('valor',prop.valor); setF('parcelas',prop.parcelas); }
  if(!d.primeiro&&prop.valor){ setF('primeiro',d.inicio||todayStr()); d.primAuto=d.primeiro; }
  if(!d.clienteId&&prop.cliente){
    const k=norm(prop.cliente);
    const hit=Object.entries(clientes).find(([,c])=>{ const a=norm(c.nome), b=norm(c.razao); return (a&&(a===k||a.includes(k)||k.includes(a)))||(b&&(b===k||b.includes(k))); });
    if(hit){ d.clienteId=hit[0]; d.cliente=hit[1].nome||hit[1].razao||''; const sel=document.getElementById('pm-cliente'); if(sel) sel.value=hit[0]; }
  }
  paintProp(d);
}
async function importIntoStages(){
  const p=P[M.id]; const url=p&&p.links&&p.links.proposta; if(!url) return;
  const draft=M.draft;
  if(draft.rows.length&&!confirm('Substituir as etapas atuais pelas da proposta?'+(draft.rows.some(r=>r.done)?' As marcações de concluída serão perdidas.':''))) return;
  toast('Lendo a proposta…');
  let prop; try{ prop=await readProposal(url); }catch(e){ toast('Não consegui ler a proposta desse projeto'); return; }
  if(!M||M.draft!==draft) return;
  if(!prop.fases.length){ toast('A proposta não tem etapas com prazo'); return; }
  draft.rows=propStages(prop,p.inicio||todayStr()); renderM();
  toast(prop.fases.length+' etapas importadas. Confira e salve.');
}

/* Financeiro do projeto: vira uma receita no módulo Financeiro (parcelas, recebimentos, cobrança, NF). */
const brl=v=>(Math.round((+v||0)*100)/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
function addMonthsD(s,n){ const [y,m,d]=s.split('-').map(Number); const last=new Date(y,m+n,0).getDate(); return ymd(new Date(y,m-1+n,Math.min(d,last))); }
function finSection(d,isNew){
  const calc=h('p',{class:'calc'});
  const upd=()=>{
    const n=Math.max(1,parseInt(d.parcelas)||1), v=+String(d.valor).replace(',','.')||0;
    if(v>0) calc.replaceChildren('Valor mensal: ',h('strong',null,brl(v/n)),n>1&&d.primeiro?' · última parcela em '+fmtDate(addMonthsD(d.primeiro,n-1)):'');
    else calc.replaceChildren('Preencha o valor para lançar a receita no Financeiro.');
  };
  const vals=['valor','parcelas','primeiro'].map(k=>{ const el=inp(d,k,k==='valor'?{type:'number',min:'0',step:'0.01',inputmode:'decimal',placeholder:'0,00'}:k==='parcelas'?{type:'number',min:'1',step:'1'}:{type:'date'}); el.addEventListener('input',upd); return el; });
  upd();
  const p=!isNew&&P[M.id];
  const rec=p&&p.receitaId&&A.fin?A.fin.receita(p.receitaId):null;
  const got=rec&&rec.received?Object.keys(rec.received).length:0;
  return h('div',{class:'subpanel pj-fin'},
    h('div',{class:'desc-head'},h('span',{class:'sec-label'},'Financeiro'),
      rec?h('button',{type:'button',class:'btn-mini',onclick:()=>{ closeM(); A.go('financeiro'); }},'Ver no Financeiro'):null),
    h('div',{class:'fields'},
      F('Valor total (R$)','valor',vals[0]),F('Parcelas','parcelas',vals[1]),F('1º recebimento','primeiro',vals[2])),
    calc,
    h('p',{class:'m-note'},rec?'Ligado à receita "'+(rec.name||'')+'" no Financeiro'+(got?' · '+got+(got===1?' parcela recebida':' parcelas recebidas'):'')+'. As alterações aqui atualizam a receita.'
      :'Ao salvar, o projeto entra em Financeiro > Receitas com as parcelas, e o sistema passa a lembrar da NF e da cobrança.'));
}
function addParsed(p,replace){
  const d=M.draft;
  if(!d.paste.trim()){ toast('Cole as etapas primeiro'); return; }
  let start=p.inicio, end=p.fim;
  if(!replace&&d.rows.length){ const last=d.rows[d.rows.length-1]; start=last.fim?addDays(last.fim,1):start; end=''; }
  const items=parseStages(d.paste,start,end);
  if(!items.length){ toast('Nenhuma etapa encontrada'); return; }
  if(replace&&d.rows.some(r=>r.done)&&!confirm('Substituir também as etapas já concluídas?')) return;
  d.rows=replace?items:[...d.rows,...items];
  d.paste=''; d.pasteOpen=false; renderM();
  toast(items.length+(items.length===1?' etapa montada':' etapas montadas'));
}
function linksOf(d){ return {miro:d.miro.trim(),proposta:d.proposta.trim(),contrato:d.contrato.trim(),grupo:d.grupo.trim()}; }
function clientIdOf(name){ const n=name.trim().toLowerCase(); const e=Object.entries(clientes).find(([,c])=>(c.nome||'').trim().toLowerCase()===n||(c.razao||'').trim().toLowerCase()===n); return e?e[0]:''; }
function saveInfo(){
  const d=M.draft;
  if(!d.nome.trim()){ document.getElementById('pm-nome').focus(); toast('Dê um nome para o projeto'); return; }
  if(!d.clienteId&&!d.cliente){ document.getElementById('pm-cliente').focus(); toast('Escolha o cliente'); return; }
  const fimChk=(M.id!=='new'&&stagesEnd(P[M.id]||{}))||d.fim;
  if(d.inicio&&fimChk&&fimChk<d.inicio){ document.getElementById('pm-fim').focus(); toast('A data final está antes do início'); return; }
  const valor=+String(d.valor).replace(',','.')||0;
  if(valor>0&&!d.primeiro){ document.getElementById('pm-primeiro').focus(); toast('Informe a data do 1º recebimento'); return; }
  const base={objetivo:(d.objetivo||'').trim(),nome:d.nome.trim(),cliente:d.cliente.trim(),clienteId:d.clienteId||clientIdOf(d.cliente),inicio:d.inicio,fim:d.fim,links:linksOf(d)};
  const isNew=M.id==='new';
  const id=isNew?'p'+newId().slice(1):M.id;
  const before=isNew?{}:P[id];
  // Receita ligada no Financeiro: cria na primeira vez, depois mantém atualizada (sem mexer nos recebimentos).
  let receitaId=before.receitaId||'', finMsg='';
  if(valor>0&&A.fin){
    const old=receitaId?A.fin.receita(receitaId):null;
    if(!old) receitaId=newId();
    A.fin.saveReceita(receitaId,{...(old||{received:{}}),name:base.nome,clientId:base.clienteId||'',
      total:Math.round(valor*100)/100,n:Math.max(1,parseInt(d.parcelas)||1),first:d.primeiro,projetoId:id,
      updatedAt:nowIso(),createdAt:(old&&old.createdAt)||nowIso()});
    finMsg=old?' · receita atualizada':' · receita lançada no Financeiro';
  }
  if(isNew){
    const fromProp=d.prop&&d.prop.fases.length;
    const etapas=fromProp?propStages(d.prop,d.inicio||todayStr()):parseStages(d.etapasTxt,d.inicio,d.fim);
    if(!base.fim&&fromProp) base.fim=propEnd(d.prop,d.inicio||todayStr());
    if(!base.fim&&etapas.length) base.fim=etapas[etapas.length-1].fim;
    if(d.prop&&d.prop.social) adoptSocial(d.prop.social);
    put(id,{...base,receitaId,status:'ativo',etapas,createdAt:nowIso()});
    closeM(); toast('Projeto criado'+finMsg); location.hash='#projetos/'+id;
  }else{
    const autoEnd=stagesEnd(before); if(autoEnd) base.fim=autoEnd;
    put(id,{...before,...base,receitaId,status:d.status});
    closeM(); toast('Projeto salvo'+finMsg);
  }
}
function saveStages(){
  const p=P[M.id]; if(!p){ closeM(); return; }
  const clean=x=>({id:x.id,nome:(x.nome||'').trim(),ini:x.ini||'',fim:x.fim||'',done:!!x.done,doneAt:x.doneAt||null});
  const rows=M.draft.rows.map(s=>({...clean(s),sub:(s.sub||[]).map(clean).filter(x=>x.nome)})).filter(s=>s.nome);
  const bad=x=>x.ini&&x.fim&&x.fim<x.ini;
  if(rows.some(s=>bad(s)||s.sub.some(bad))){ toast('Alguma etapa ou subetapa termina antes de começar'); return; }
  const recessos=(M.draft.recessos||[]).filter(r=>r.ini).map(r=>({id:r.id||('r'+newId().slice(1)),ini:r.ini,fim:r.fim&&r.fim>=r.ini?r.fim:r.ini,nome:(r.nome||'').trim()}))
    .sort((x,y)=>x.ini<y.ini?-1:1);
  const next={...p,etapas:rows,recessos};
  const last=stagesEnd(next); if(last) next.fim=last;
  put(M.id,next); closeM(); toast('Etapas salvas');
}
function saveRemind(){
  const d=M.draft;
  putCfg({whatsapp:d.whatsapp.trim(),waVick:d.waVick.trim(),waDan:d.waDan.trim(),site:d.site.trim(),biblioteca:d.biblioteca.trim(),insta:d.insta.trim(),playlist:d.playlist.trim()});
  closeM(); toast('Links da Remind salvos');
}
function doDelete(){
  const p=P[M.id]; if(!p) return;
  const rec=p.receitaId&&A.fin?A.fin.receita(p.receitaId):null;
  const got=rec&&rec.received?Object.keys(rec.received).length:0;
  const finTxt=rec?' A receita dele no Financeiro também será excluída'+(got?', inclusive '+got+(got===1?' parcela já marcada como recebida':' parcelas já marcadas como recebidas'):'')+'.':'';
  if(!confirm('Excluir o projeto "'+(p.nome||'Sem nome')+'"? A página do cliente sai do ar.'+finTxt+' Isso não pode ser desfeito.')) return;
  const id=M.id; closeM(); del(id);
  const n=A.fin?A.fin.removeProjeto(id,p.receitaId):0;
  toast(n?'Projeto e receita excluídos':'Projeto excluído'); location.hash='#projetos';
}

/* ---------- ligação ---------- */
document.getElementById('pj-back').addEventListener('click',()=>{ location.hash='#projetos'; });
document.addEventListener('keydown',e=>{ if(e.key==='Escape'&&M) closeM(); });
A.onLeave.push(()=>{ M=null; });
A.onRoute.push((view,sub)=>{
  if(view!=='projetos') return;
  const changed=sub!==route; route=sub;
  if(changed){ if(M) closeM(); render(); const r=document.getElementById('pj-root'); if(r) r.scrollTop=0; }
});
if(A.route&&A.route.view==='projetos') route=A.route.sub||'';

A.whenDb.then(db=>{
  pdb=db;
  const note=document.getElementById('pj-note');
  if(!db){
    try{ const x=JSON.parse(localStorage.getItem(LKEY)||'{}'); P=x.P||{}; if(x.cfg) cfg={...DEFAULT_CFG,...x.cfg}; }catch(e){}
    try{ clientes=(JSON.parse(localStorage.getItem('remind-financeiro')||'{}').clientes)||{}; }catch(e){}
    loaded=true; fromServer=true; note.textContent='Salvando só neste navegador'; render(); return;
  }
  db.collection('projetos').onSnapshot(snap=>{
    const next={}; snap.docs.forEach(d=>{ next[d.id]=d.data(); }); P=next;
    if(!snap.metadata.fromCache){ fromServer=true; note.textContent=''; }
    loaded=true; render();
  },()=>{ note.textContent='Não foi possível carregar os projetos'; });
  db.doc('meta/projetos').onSnapshot(s=>{ if(s.exists) cfg={...DEFAULT_CFG,...s.data()}; render(); },()=>{});
  let cliFirst=true;
  db.collection('clientes').onSnapshot(snap=>{
    const n={}; snap.docs.forEach(d=>{ n[d.id]=d.data(); });
    const changed=cliFirst?[]:Object.keys(n).filter(id=>(n[id].logo||'')!==((clientes[id]||{}).logo||''));
    clientes=n; cliFirst=false;
    const hit=Object.values(P).filter(p=>changed.includes(p.clienteId)&&mirrorIds(p).length);
    if(hit.length&&pdb){
      writing=writing.then(()=>{ const b=pdb.batch(); hit.forEach(p=>mirrorIds(p).forEach(k=>b.set(pdb.collection('projetosPublic').doc(k),mirrorOf(p)))); return b.commit(); }).catch(()=>{});
    }
  },()=>{});
});
})();
