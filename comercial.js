/* Módulo Comercial: funil de leads em kanban (mesmo layout do TO-DO). */
(function(){
const A=window.APP; if(!A) return;
const {h,fmtDate,fmtStamp,toast,avatar,ICON,newId,PEOPLE}=A;

const STAGES=[
  {id:'lead',name:'Lead',color:'#8a8d96'},
  {id:'qualificado',name:'Qualificados',color:'#2f8fdc'},
  {id:'abordado',name:'Abordados',color:'#4fb3d9'},
  {id:'followup',name:'Follow-up',color:'#a245f0'},
  {id:'reuniao',name:'Reunião agendada',color:'#e3a12a'},
  {id:'noshow',name:'No-show',color:'#e8743b'},
  {id:'producao',name:'Produção de proposta',color:'#7a6cf0'},
  {id:'proposta',name:'Proposta enviada',color:'#d65db1'},
  {id:'ganho',name:'Ganho',color:'#2fb37a'},
  {id:'perdido',name:'Perdido',color:'#ff4f5e'}
];
const FUNNEL=STAGES.filter(s=>s.id!=='perdido').map(s=>s.id);   // ordem do funil (Perdido fica fora)
const stageOf=l=>STAGES.some(s=>s.id===l.status)?l.status:'lead';
const stageName=id=>(STAGES.find(s=>s.id===id)||STAGES[0]).name;

// Principal desafio → valor estimado (editável em "Valores").
const DEFAULT_DESAFIOS=[
  {id:'branding',nome:'Branding / identidade visual',valor:0},
  {id:'site',nome:'Site / landing page',valor:0},
  {id:'social',nome:'Social media / conteúdo',valor:0},
  {id:'trafego',nome:'Tráfego pago',valor:0},
  {id:'estrategia',nome:'Estratégia de marketing',valor:0},
  {id:'outro',nome:'Outro',valor:0}
];
let cfg={desafios:DEFAULT_DESAFIOS};
const desafios=()=>Array.isArray(cfg.desafios)&&cfg.desafios.length?cfg.desafios:DEFAULT_DESAFIOS;
const desafioOf=id=>desafios().find(d=>d.id===id)||null;
const valorOf=l=>{ const d=desafioOf(l.desafio); return d?(+d.valor||0):0; };

const LKEY='remind-comercial';
let leads={}, cdb=null, loaded=false;
let openId=null, newStage='lead', histOpen=false, confirmDel=false, cfgOpen=false, cEdit=null;
let writing=Promise.resolve();

/* ---------- utilidades ---------- */
const brl0=v=>Math.round(+v||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL',maximumFractionDigits:0});
const onlyDigits=s=>String(s||'').replace(/\D/g,'');
function fmtPhone(s){
  let d=onlyDigits(s); if(d.length>11&&d.startsWith('55')) d=d.slice(2); d=d.slice(0,11);
  if(d.length<=2) return d.length?'('+d:'';
  if(d.length<=6) return '('+d.slice(0,2)+') '+d.slice(2);
  if(d.length<=10) return '('+d.slice(0,2)+') '+d.slice(2,6)+'-'+d.slice(6);
  return '('+d.slice(0,2)+') '+d.slice(2,7)+'-'+d.slice(7);
}
const waLink=s=>{ const d=onlyDigits(s); return d.length>=10?'https://wa.me/'+(d.startsWith('55')&&d.length>11?d:'55'+d):null; };
const me=()=>A.me?A.me():null;
const nowIso=()=>new Date().toISOString();
function withLog(l,text){ const hist=(l.history||[]).slice(-40); hist.push({at:nowIso(),text}); return {...l,history:hist,updatedAt:nowIso()}; }
// Etapas já alcançadas (para os totais da visão geral).
function reached(l,sid){
  if(l.reached&&l.reached[sid]) return true;
  const i=FUNNEL.indexOf(stageOf(l)), j=FUNNEL.indexOf(sid);
  return i>=0&&j>=0&&i>=j;
}
// Marca a entrada na etapa atual: stageAt = quando entrou; reached = primeira vez em cada etapa.
function markReached(l,at){ const s=stageOf(l), t=at||nowIso(); return {...l,stageAt:t,reached:l.reached&&l.reached[s]?l.reached:{...(l.reached||{}),[s]:t}}; }

/* ---------- regras automáticas ---------- */
// Qualificado → tarefa "Abordagem comercial"; Follow-up → tarefa "Follow-up" (prazo: 1 dia útil).
// Abordados há 1 semana → vai sozinho para Follow-up.
const BOTH='Ambos', WEEK=7*864e5;
function addBizDays(n){ const d=new Date(); while(n>0){ d.setDate(d.getDate()+1); const w=d.getDay(); if(w!==0&&w!==6) n--; } return A.ymd(d); }
const leadUrl=id=>location.origin+location.pathname+'#comercial/'+id;
const TASK_RULES={
  qualificado:{title:'Abordagem comercial · ',head:'Fazer a abordagem comercial deste lead qualificado.'},
  followup:{title:'Follow-up · ',head:'Fazer o follow-up deste lead.'},
  producao:{title:'Produzir proposta · ',head:'Produzir a proposta comercial deste lead.',owner:'Ambos',days:1}
};
// Follow-up agendado (followAt): a tarefa vence no próprio dia (fim de semana: sexta anterior). Sem data: 1 dia útil após entrar na etapa.
function followDue(l){
  if(!l.followAt) return addBizDays(1);
  const [y,m,d]=l.followAt.split('-').map(Number);
  const due=A.bizBefore(A.ymd(new Date(y,m-1,d))), t=A.todayStr();
  return due<t?t:due;
}
const statusFor=due=>due<=A.todayStr()?'hoje':due<=A.weekEndStr()?'semana':'backlog';
const taskIdOf=(id,l)=>'co_'+stageOf(l)+'_'+id+'_'+String(l.stageAt||'').replace(/\D/g,'').slice(0,12);
// Data de follow-up mudou com o lead já em Follow-up: ajusta o prazo da tarefa aberta (ou cria se não existir).
function syncFollow(id,l){
  if(stageOf(l)!=='followup'||!A.addTask) return;
  const t=A.getTasks()[taskIdOf(id,l)];
  if(!t){ stageTask(id,l,false); return; }
  if(t.status==='concluido') return;
  const due=followDue(l); if(t.due===due) return;
  A.addTask(taskIdOf(id,l),{...t,due,status:statusFor(due)},'Prazo ajustado pelo Comercial'+(l.followAt?' (follow-up em '+fmtDate(l.followAt)+')':''));
}
function stageTask(id,l,auto){
  const st=stageOf(l), R=TASK_RULES[st]; if(!R||!A.addTask) return;
  const tid=taskIdOf(id,l);
  if(A.getTasks()[tid]) return;
  const d=desafioOf(l.desafio), who=l.nome+(l.empresa?' ('+l.empresa+')':'');
  const description=R.head+'\n\n'+
    'Lead: '+(l.nome||'—')+'\n'+
    'Empresa: '+(l.empresa||'—')+'\n'+
    'WhatsApp: '+(l.whatsapp||'—')+'\n'+
    'E-mail: '+(l.email||'—')+'\n'+
    'Principal desafio: '+(d?d.nome:'—')+'\n'+
    'Valor estimado: '+brl0(valorOf(l))+'\n'+
    (st==='followup'&&l.followAt?'Follow-up agendado para: '+fmtDate(l.followAt)+'\n':'')+'\n'+
    'Abrir o lead: '+leadUrl(id)+'\n\n'+
    'Criada automaticamente pelo Comercial.';
  const due=st==='followup'?followDue(l):addBizDays(R.days||1);
  const status=(st==='followup'&&l.followAt)||R.owner?statusFor(due):'semana';
  A.addTask(tid,{title:R.title+who,due,status,owner:R.owner||(auto?BOTH:(me()||BOTH)),description},'Criada pelo Comercial ('+stageName(st)+')');
}
let autoBusy=false;
function runAuto(){
  if(!loaded||autoBusy) return;
  autoBusy=true;
  try{
    const now=Date.now();
    for(const [id,l] of Object.entries(leads)){
      if(stageOf(l)!=='abordado') continue;
      const since=l.stageAt||(l.reached&&l.reached.abordado)||l.updatedAt||l.createdAt; if(!since) continue;
      const t=Date.parse(since); if(!(now-t>=WEEK)) continue;
      // Data fixa (entrada + 7 dias): se as duas pessoas estiverem com o sistema aberto, gravam a mesma coisa.
      const n=withLog(markReached({...l,status:'followup',order:null,orderCol:null},new Date(t+WEEK).toISOString()),'Movido automaticamente para Follow-up (1 semana em Abordados)');
      put(id,n); stageTask(id,n,true);
    }
  } finally { autoBusy=false; }
}
// Comentário novo de outra pessoa.
function lastOther(l){ const m=me(); if(!m) return ''; return (l.comments||[]).filter(c=>c.author&&c.author!==m).reduce((x,c)=>c.at>x?c.at:x,''); }
function unread(l){ const m=me(), at=lastOther(l); if(!m||!at) return false; return at>((l.seen&&l.seen[m])||''); }
function markSeen(id){
  const m=me(), l=leads[id]; if(!m||!l||!unread(l)) return false;
  const v=lastOther(l)>nowIso()?lastOther(l):nowIso();
  leads[id]={...l,seen:{...(l.seen||{}),[m]:v}};
  if(cdb) cdb.collection('leads').doc(id).update({['seen.'+m]:v}).catch(()=>{}); else saveLocal();
  return true;
}

/* ---------- gravação ---------- */
function saveLocal(){ try{ localStorage.setItem(LKEY,JSON.stringify({leads,cfg})); }catch(e){} }
function put(id,data){
  leads[id]=data; render();
  if(!cdb){ saveLocal(); return; }
  writing=writing.then(()=>cdb.collection('leads').doc(id).set(data)).catch(()=>toast('Não foi possível salvar. Tente de novo.'));
}
function del(id){
  delete leads[id]; render();
  if(!cdb){ saveLocal(); return; }
  writing=writing.then(()=>cdb.collection('leads').doc(id).delete()).catch(()=>toast('Não foi possível excluir.'));
}
function putCfg(next){
  cfg={...cfg,...next}; render();
  if(!cdb){ saveLocal(); return; }
  writing=writing.then(()=>cdb.doc('meta/comercial').set(cfg)).catch(()=>toast('Não foi possível salvar. Tente de novo.'));
}

/* ---------- quadro ---------- */
function sortLeads(a,b){
  const oa=a[1].orderCol===stageOf(a[1])&&a[1].order!=null?a[1].order:Infinity, ob=b[1].orderCol===stageOf(b[1])&&b[1].order!=null?b[1].order:Infinity;
  if(oa!==ob) return oa<ob?-1:1;
  return (b[1].createdAt||'')<(a[1].createdAt||'')?-1:1;   // mais novos primeiro
}
let dragId=null;
function dropAt(id,stage,beforeId,shown){
  const l=leads[id]; if(!l||beforeId===id) return;
  const moved=stageOf(l)!==stage.id;
  const all=Object.entries(leads).filter(([k,x])=>k!==id&&stageOf(x)===stage.id).sort(sortLeads).map(([k])=>k);
  let at=beforeId?all.indexOf(beforeId):-1;
  if(at<0){ const vis=shown.filter(k=>k!==id); const last=vis.length?all.indexOf(vis[vis.length-1]):-1; at=last<0?all.length:last+1; }
  all.splice(at,0,id);
  all.forEach((k,i)=>{
    const x=leads[k], o=i*10;
    if(k===id){ let n={...x,status:stage.id,order:o,orderCol:stage.id}; if(moved) n=withLog(markReached(n),'Movido para '+stage.name); put(k,n); if(moved) stageTask(k,n,false); }
    else if(x.order!==o||x.orderCol!==stage.id) put(k,{...x,order:o,orderCol:stage.id});
  });
}
function cardEl(id,l){
  const ncom=(l.comments||[]).length, nu=unread(l);
  const c=h('div',{class:'card co-card'+(nu?' card-unread':''),role:'button',tabindex:'0',draggable:'true','data-id':id,onclick:()=>openModal(id),
      onkeydown:e=>{ if(e.target===c&&(e.key==='Enter'||e.key===' ')){ e.preventDefault(); openModal(id); } }},
    h('div',{class:'co-top'},
      h('p',{class:'card-title'},l.nome||'Sem nome'),
      h('span',{class:'co-val'},brl0(valorOf(l)))),
    l.empresa?h('p',{class:'co-emp'},l.empresa):null,
    h('div',{class:'card-foot'},
      h('span',{class:'co-origem'},l.whatsapp?fmtPhone(l.whatsapp):(l.origem||'—')),
      ncom?h('span',{class:'c-count'+(nu?' new':''),title:ncom+' comentário(s)'+(nu?' · comentário novo':'')},h('span',{html:ICON.chat,'aria-hidden':'true',style:'display:flex'}),ncom):null));
  c.addEventListener('dragstart',e=>{ dragId=id; e.dataTransfer.setData('text/plain',id); e.dataTransfer.effectAllowed='move'; c.classList.add('dragging'); });
  c.addEventListener('dragend',()=>{ dragId=null; c.classList.remove('dragging'); document.querySelectorAll('#co-board .drop-line').forEach(x=>x.remove()); document.querySelectorAll('#co-board .col-body.over').forEach(x=>x.classList.remove('over')); });
  return c;
}
const MAIL='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/></svg>';
const WA='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21l1.7-5A8.5 8.5 0 1 1 8 19.3z"/><path d="M9 9.5c0 3 2.5 5.5 5.5 5.5l1-1.6-2-1-1 .8a4 4 0 0 1-1.7-1.7l.8-1-1-2z"/></svg>';

function tiles(all){
  const total=all.length;
  const n=sid=>all.filter(l=>reached(l,sid)).length;
  const pct=v=>total?Math.round(v/total*100)+'% dos leads':'—';
  const won=all.filter(l=>stageOf(l)==='ganho');
  const T=(label,v,side,cls)=>h('div',{class:'co-tile'+(cls?' '+cls:'')},h('span',{class:'tile-label'},label),h('div',{class:'co-tile-foot'},h('span',{class:'co-big'},v),side?h('span',{class:'co-side'},side):null));
  return [
    T('Total de leads',total,null),
    T('Qualificados',n('qualificado'),pct(n('qualificado'))),
    T('Abordados',n('abordado'),pct(n('abordado'))),
    T('Reuniões marcadas',n('reuniao'),pct(n('reuniao'))),
    T('Propostas enviadas',n('proposta'),pct(n('proposta'))),
    T('Ganhos',won.length,brl0(won.reduce((s,l)=>s+valorOf(l),0)))
  ];
}
function render(){
  const root=document.getElementById('co-board'); if(!root) return;
  const all=Object.entries(leads);
  const open=all.filter(([,l])=>!['ganho','perdido'].includes(stageOf(l))).length;
  const nav=document.getElementById('nav-count-co'); if(nav) nav.textContent=open||'';
  document.getElementById('co-tiles').replaceChildren(...tiles(all.map(([,l])=>l)));
  root.replaceChildren(...STAGES.map(st=>{
    const items=all.filter(([,l])=>stageOf(l)===st.id).sort(sortLeads);
    const sum=items.reduce((s,[,l])=>s+valorOf(l),0);
    const body=h('div',{class:'col-body','data-col':st.id},
      items.length?items.map(([id,l])=>cardEl(id,l)):h('div',{class:'empty-col'},st.id==='lead'&&!all.length?(loaded?'Nenhum lead ainda. Cadastre o primeiro em "Novo lead".':'Carregando…'):'Arraste leads para cá.'));
    const line=h('div',{class:'drop-line','aria-hidden':'true'});
    const beforeEl=y=>[...body.querySelectorAll('.card:not(.dragging)')].find(c=>{ const r=c.getBoundingClientRect(); return y<r.top+r.height/2; })||null;
    body.addEventListener('dragover',e=>{
      if(!dragId) return;
      e.preventDefault(); body.classList.add('over');
      const b=beforeEl(e.clientY); if(b) body.insertBefore(line,b); else { const cs=body.querySelectorAll('.card'); cs.length?cs[cs.length-1].after(line):body.append(line); }
    });
    body.addEventListener('dragleave',e=>{ if(!body.contains(e.relatedTarget)){ body.classList.remove('over'); line.remove(); } });
    body.addEventListener('drop',e=>{
      e.preventDefault(); body.classList.remove('over');
      const b=beforeEl(e.clientY); line.remove();
      const id=e.dataTransfer.getData('text/plain'); if(!leads[id]) return;
      dropAt(id,st,b?b.dataset.id:null,[...body.querySelectorAll('.card')].map(c=>c.dataset.id));
    });
    return h('section',{class:'col',style:'--colc:'+st.color},
      h('div',{class:'col-head'},h('span',{class:'dot'}),h('h2',null,st.name),h('span',{class:'n'},items.length),
        h('span',{class:'co-sum',title:'Soma do valor estimado dos leads desta coluna'},brl0(sum))),
      body);
  }));
  if(openId){ if(openId!=='new'&&leads[openId]&&unread(leads[openId])&&markSeen(openId)) return render(); renderModal(); }
  if(cfgOpen) renderCfg();
}

/* ---------- modal do lead ---------- */
const mroot=()=>{ let r=document.getElementById('co-modal-root'); if(!r){ r=h('div',{id:'co-modal-root'}); document.body.append(r); } return r; };
function openModal(id,stage){ const seen=id!=='new'&&markSeen(id); openId=id; newStage=stage||'lead'; histOpen=false; confirmDel=false; cEdit=null; renderModal(true); if(seen) render(); }
function closeModal(){ openId=null; confirmDel=false; mroot().replaceChildren(); if(/^#comercial\//.test(location.hash)) history.replaceState(null,'','#comercial'); }
const g=k=>document.getElementById(k);
function formValues(){
  return {nome:g('co-nome').value.trim(),empresa:g('co-empresa').value.trim(),desafio:g('co-desafio').value,
    whatsapp:fmtPhone(g('co-wa').value),email:g('co-email').value.trim(),status:g('co-status').value,followAt:g('co-follow').value||''};
}
function renderModal(fresh){
  const isNew=openId==='new', l=isNew?null:leads[openId];
  if(!isNew&&!l){ closeModal(); return; }
  const vals=!fresh&&g('co-nome')?formValues()
    :isNew?{nome:'',empresa:'',desafio:'',whatsapp:'',email:'',status:newStage,followAt:''}
    :{nome:l.nome||'',empresa:l.empresa||'',desafio:l.desafio||'',whatsapp:l.whatsapp||'',email:l.email||'',status:stageOf(l),followAt:l.followAt||''};
  const subText=g('co-sub')?g('co-sub').value:'';
  const focusId=document.activeElement&&document.activeElement.id;
  const who=me();
  const sel=(id,opts,val)=>h('select',{class:'input',id},opts.map(o=>h('option',{value:o.v,selected:o.v===val?'selected':null},o.l)));
  const F=(id,label,el)=>h('div',{class:'field'},h('label',{for:id},label),el);
  const valEl=h('strong',{id:'co-valor'},brl0((desafioOf(vals.desafio)||{}).valor));
  const fields=h('div',{class:'fields two'},
    F('co-empresa','Empresa',h('input',{class:'input',id:'co-empresa',value:vals.empresa,placeholder:'Nome da empresa'})),
    F('co-desafio','Principal desafio',sel('co-desafio',[{v:'',l:'Selecione…'}].concat(desafios().map(d=>({v:d.id,l:d.nome}))),vals.desafio)),
    F('co-wa','WhatsApp',h('input',{class:'input',id:'co-wa',type:'tel',inputmode:'tel',value:vals.whatsapp,placeholder:'(11) 99999-9999',
      oninput:e=>{ e.target.value=fmtPhone(e.target.value); }})),
    F('co-email','E-mail (opcional)',h('input',{class:'input',id:'co-email',type:'email',value:vals.email,placeholder:'nome@empresa.com'})),
    F('co-status','Etapa',sel('co-status',STAGES.map(s=>({v:s.id,l:s.name})),vals.status)));
  const follow=h('div',{class:'co-follow',hidden:vals.status==='followup'?null:''},
    h('label',{for:'co-follow'},'Fazer follow-up no dia'),
    h('input',{class:'input',id:'co-follow',type:'date',value:vals.followAt}),
    h('small',null,'A tarefa no TO-DO vence nesse dia. Sem data: 1 dia útil depois de entrar em Follow-up.'));
  const origem=isNew?'Cadastro manual'+(who?' · '+who:''):(l.origem||'—');
  const auto=h('div',{class:'co-auto'},
    h('div',null,h('span',{class:'sec-label'},'Origem'),h('span',null,origem)),
    h('div',null,h('span',{class:'sec-label'},'Valor estimado'),valEl),
    !isNew&&l.createdAt?h('div',null,h('span',{class:'sec-label'},'Entrou em'),h('span',null,fmtDate(l.createdAt.slice(0,10)))):null);
  const mailOf=e=>{ e=String(e||'').trim(); return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)?'mailto:'+e:null; };
  const act=(label,icon,cls,get,missing)=>{
    const b=h('button',{type:'button',class:'co-act '+cls,onclick:()=>{ const u=get(); if(!u){ toast(missing); return; } if(cls==='wa') window.open(u,'_blank','noopener'); else location.href=u; }},
      h('span',{html:icon,'aria-hidden':'true',style:'display:flex'}),label);
    return b;
  };
  const acts=h('div',{class:'co-acts'},
    act('Enviar WhatsApp',WA,'wa',()=>waLink(g('co-wa').value),'Cadastre o WhatsApp do lead'),
    act('Enviar e-mail',MAIL,'mail',()=>mailOf(g('co-email').value),'Cadastre um e-mail válido'));
  const syncActs=()=>{ acts.children[0].classList.toggle('off',!waLink(g('co-wa').value)); acts.children[1].classList.toggle('off',!mailOf(g('co-email').value)); };
  const body=h('div',{class:'m-body'},acts,fields,follow,auto);

  if(!isNew){
    const comments=l.comments||[];
    const list=comments.length
      ? h('ul',{class:'comments'},comments.map(c=>A.commentEl(c,{scope:'co:'+openId,editKey:cEdit,
          canEdit:x=>!me()||x.author===me(),
          onEdit:k=>{ cEdit=k; renderModal(); },
          onSave:(k,text)=>{ const l0=leads[openId]; if(!l0) return; cEdit=null; put(openId,withLog({...l0,comments:A.editComments(l0.comments,k,text)},(me()||'Alguém')+' editou um comentário')); renderModal(); toast('Comentário editado'); }})))
      : h('p',{class:'c-empty'},'Nenhum comentário ainda.');
    const composer=h('div',{class:'subpanel composer'},
      h('div',{class:'field'},h('label',{for:'co-sub'},'Novo comentário'),
        h('textarea',{class:'input',id:'co-sub',placeholder:'Como foi o contato, próximos passos… Enter envia, Shift+Enter quebra a linha.',
          onkeydown:e=>{ if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){ e.preventDefault(); doSend(); } }},subText)),
      h('div',{class:'row composer-row'},
        who?h('span',{class:'as-label'},'Comentando como '+who)
          :[h('label',{class:'as-label',for:'co-author'},'Comentando como'),sel('co-author',PEOPLE.map(p=>({v:p,l:p})),PEOPLE[0])],
        h('span',{class:'spacer'}),
        h('button',{type:'button',class:'btn-mini',onclick:doSend},'Enviar')));
    { const ta=composer.querySelector('textarea'); ta.before(A.fmtTools(ta)); A.draftBind(ta,'co:'+openId); }
    body.append(h('div',{class:'field'},h('span',{class:'sec-label'},'Comentários ('+comments.length+')'),list,composer));
    if(l.history&&l.history.length){
      const det=h('details',{class:'hist-box',open:histOpen?'':null},h('summary',{class:'sec-label'},'Histórico'),
        h('ul',{class:'history'},l.history.slice().reverse().slice(0,12).map(x=>h('li',null,h('time',null,fmtStamp(x.at)),h('span',null,x.text)))));
      det.addEventListener('toggle',()=>{ histOpen=det.open; });
      body.append(det);
    }
  }
  const foot=h('div',{class:'m-foot'},
    isNew?null:h('button',{type:'button',class:'link-danger',onclick:()=>{ if(!confirmDel){ confirmDel=true; renderModal(); return; } del(openId); closeModal(); toast('Lead excluído'); }},confirmDel?'Clique de novo para excluir':'Excluir'),
    h('span',{class:'spacer'}),
    h('button',{type:'button',class:'btn btn-primary',onclick:isNew?doCreate:doSave},isNew?'Cadastrar lead':'Salvar'));
  const modal=h('div',{class:'modal',role:'dialog','aria-modal':'true','aria-labelledby':'co-nome'},
    h('div',{class:'m-head'},
      h('input',{class:'m-title',id:'co-nome',value:vals.nome,placeholder:'Nome do lead','aria-label':'Nome do lead'}),
      h('button',{type:'button',class:'icon-btn','aria-label':'Fechar',html:ICON.x,onclick:closeModal})),
    body,foot);
  const ov=h('div',{class:'overlay',onclick:e=>{ if(e.target===ov) closeModal(); }},modal);
  mroot().replaceChildren(ov);
  syncActs(); g('co-wa').addEventListener('input',syncActs); g('co-email').addEventListener('input',syncActs);
  g('co-status').addEventListener('change',e=>{ follow.hidden=e.target.value!=='followup'; });
  g('co-desafio').onchange=e=>{ g('co-valor').textContent=brl0((desafioOf(e.target.value)||{}).valor); };
  const f=g(fresh&&isNew?'co-nome':focusId); if(f) f.focus({preventScroll:true});
}
function readComment(){
  const el=g('co-sub'); const text=el?el.value.trim():''; if(!text) return null;
  const a=me()||(g('co-author')||{}).value||PEOPLE[0];
  A.draftClear('co:'+openId);
  return {author:a,text,at:nowIso()};
}
function validate(v){
  if(!v.nome){ g('co-nome').focus(); toast('Informe o nome do lead'); return false; }
  if(onlyDigits(v.whatsapp).length&&onlyDigits(v.whatsapp).length<10){ g('co-wa').focus(); toast('WhatsApp incompleto'); return false; }
  return true;
}
function doCreate(){
  const v=formValues(); if(!validate(v)) return;
  const who=me(), id='l'+newId().slice(1);
  const n=withLog(markReached({...v,origem:'Cadastro manual'+(who?' · '+who:''),comments:[],createdAt:nowIso(),createdBy:who||''}),'Cadastrado em '+stageName(v.status)+(who?' por '+who:''));
  put(id,n); stageTask(id,n,false);
  closeModal(); toast('Lead cadastrado');
}
function doSave(){
  const id=openId, before=leads[id]; if(!before) return;
  const v=formValues(); if(!validate(v)) return;
  let l={...before,...v}, log='Editado';
  const c=readComment(); if(c){ l={...l,comments:(l.comments||[]).concat(c)}; log=c.author+' comentou'; }
  const moved=v.status!==stageOf(before);
  if(moved){ l=markReached({...l,order:null,orderCol:null}); log+=' · movido para '+stageName(v.status); }
  const fuChanged=(v.followAt||'')!==(before.followAt||'');
  if(fuChanged&&log==='Editado') log=v.followAt?'Follow-up agendado para '+fmtDate(v.followAt):'Data de follow-up removida';
  else if(fuChanged) log+=' · '+(v.followAt?'follow-up agendado para '+fmtDate(v.followAt):'data de follow-up removida');
  l=withLog(l,log); put(id,l); if(moved) stageTask(id,l,false); else if(fuChanged) syncFollow(id,l); closeModal(); toast('Lead salvo');
}
function doSend(){
  const id=openId, l=leads[id]; if(!l) return;
  const c=readComment(); if(!c){ const el=g('co-sub'); if(el) el.focus(); return; }
  g('co-sub').value='';
  put(id,withLog({...l,comments:(l.comments||[]).concat(c)},c.author+' comentou'));
  const el=g('co-sub'); if(el) el.focus();
  const list=document.querySelector('#co-modal-root .comments'); if(list) list.scrollTop=list.scrollHeight;
  toast('Comentário enviado');
}

/* ---------- valores por desafio ---------- */
let cfgDraft=null;
function openCfg(){ cfgDraft=desafios().map(d=>({...d})); cfgOpen=true; renderCfg(true); }
function closeCfg(){ cfgOpen=false; cfgDraft=null; mroot().replaceChildren(); }
function readCfg(){ document.querySelectorAll('.co-cfg-list .co-cfg-row').forEach((r,i)=>{ const d=cfgDraft[i]; if(!d) return; d.nome=r.querySelector('.c-n').value; d.valor=parseFloat(String(r.querySelector('.c-v').value).replace(/\./g,'').replace(',','.'))||0; }); }
function renderCfg(fresh){
  if(!fresh) readCfg();
  const rows=cfgDraft.map((d,i)=>h('div',{class:'co-cfg-row'},
    h('input',{class:'input c-n',value:d.nome,placeholder:'Desafio','aria-label':'Desafio'}),
    h('input',{class:'input c-v',inputmode:'decimal',value:d.valor?String(d.valor).replace('.',','):'',placeholder:'0','aria-label':'Valor estimado (R$)'}),
    h('button',{type:'button',class:'icon-btn','aria-label':'Remover',html:ICON.x,onclick:()=>{ readCfg(); cfgDraft.splice(i,1); renderCfg(true); }})));
  const modal=h('div',{class:'modal',role:'dialog','aria-modal':'true','aria-label':'Valores por desafio'},
    h('div',{class:'m-head'},h('strong',{class:'co-cfg-title'},'Valor estimado por desafio'),h('span',{class:'spacer',style:'flex:1'}),
      h('button',{type:'button',class:'icon-btn','aria-label':'Fechar',html:ICON.x,onclick:closeCfg})),
    h('div',{class:'m-body'},
      h('p',{class:'batch-hint'},'O valor estimado de cada lead vem do principal desafio escolhido. Ao mudar um valor aqui, todos os leads com esse desafio são atualizados.'),
      h('div',{class:'co-cfg-row head'},h('span',null,'Desafio'),h('span',null,'Valor (R$)'),h('span')),
      h('div',{class:'co-cfg-list'},rows),
      h('div',null,h('button',{type:'button',class:'btn-mini',onclick:()=>{ readCfg(); cfgDraft.push({id:'d'+Date.now().toString(36),nome:'',valor:0}); renderCfg(true); const ns=document.querySelectorAll('.co-cfg-list .c-n'); ns[ns.length-1].focus(); }},'+ Adicionar desafio'))),
    h('div',{class:'m-foot'},h('span',{class:'spacer'}),
      h('button',{type:'button',class:'btn btn-primary',onclick:()=>{ readCfg(); const list=cfgDraft.filter(d=>d.nome.trim()).map(d=>({...d,nome:d.nome.trim()})); if(!list.length){ toast('Cadastre ao menos um desafio'); return; } putCfg({desafios:list}); closeCfg(); toast('Valores salvos'); }},'Salvar')));
  const ov=h('div',{class:'overlay',onclick:e=>{ if(e.target===ov) closeCfg(); }},modal);
  if(fresh||!mroot().firstChild) mroot().replaceChildren(ov);
}

/* ---------- ligação ---------- */
document.getElementById('co-new').addEventListener('click',()=>openModal('new','lead'));
document.getElementById('co-cfg').addEventListener('click',openCfg);
document.addEventListener('keydown',e=>{ if(e.key!=='Escape') return; if(openId) closeModal(); if(cfgOpen) closeCfg(); });
A.onLeave.push(()=>{ if(openId) closeModal(); if(cfgOpen) closeCfg(); });
// A rota inicial já foi tratada antes deste arquivo carregar: guarda o lead pedido no link.
let pendingOpen=A.route&&A.route.view==='comercial'&&A.route.sub?A.route.sub:null;
A.onRoute.push((v,sub)=>{ if(v!=='comercial') return; render(); if(sub){ if(leads[sub]) openModal(sub); else pendingOpen=sub; } });
function afterLoad(){ if(pendingOpen&&leads[pendingOpen]){ const id=pendingOpen; pendingOpen=null; openModal(id); } A.tasksReady.then(runAuto); }
setInterval(runAuto,60*60*1000);

A.whenDb.then(db=>{
  const note=document.getElementById('co-note');
  if(!db){
    try{ const s=JSON.parse(localStorage.getItem(LKEY)||'{}'); leads=s.leads||{}; if(s.cfg) cfg={...cfg,...s.cfg}; }catch(e){}
    loaded=true; note.textContent='Salvando só neste navegador'; render(); afterLoad(); return;
  }
  cdb=db;
  db.collection('leads').onSnapshot(snap=>{
    const next={}; snap.docs.forEach(d=>{ next[d.id]=d.data(); }); leads=next;
    if(!snap.metadata.fromCache){ loaded=true; note.textContent=''; }
    render(); if(loaded) afterLoad();
  },()=>{ note.textContent='Não foi possível carregar os leads'; });
  db.doc('meta/comercial').onSnapshot(s=>{ if(s.exists) cfg={...cfg,...s.data()}; render(); },()=>{});
});
render();
})();
