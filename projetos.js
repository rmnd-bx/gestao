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
const DEFAULT_CFG={whatsapp:'',waVick:'',waDan:'',site:'https://rmnd.com.br',biblioteca:'',insta:'',linkedin:'https://www.linkedin.com/company/remindbx/',playlist:''};
const STATE_L={done:'Concluída',now:'Em andamento',late:'Atrasada',next:'A fazer'};
// Atrasada só depois da Finalização; sem Finalização, vale o Prazo estimado.
function stageState(s,today){ if(s.done) return 'done'; const lim=s.fin||s.fim; if(lim&&lim<today) return 'late'; if(s.ini&&s.ini<=today) return 'now'; return 'next'; }
// Final estimado = último dia do último item do cronograma (etapas e subetapas); sem datas, vale o informado.
const stagesEnd=p=>(p.etapas||[]).flatMap(s=>[s.fim,...(s.sub||[]).map(x=>x.fim)]).filter(Boolean).sort().pop()||'';
const endOf=p=>stagesEnd(p)||p.fim||'';
const progressOf=p=>{ const e=p.etapas||[]; return e.length?e.filter(x=>x.done).length/e.length:0; };

const SV=p=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+p+'</svg>';
/* Ícones: família Line Awesome do REMIND® Assets (Figma), em uma cor só (currentColor). */
const LA=p=>'<svg viewBox="0 0 15.1191 15.1191" fill="currentColor" aria-hidden="true">'+p+'</svg>';
const IC={
  grip:LA('<path d="M3.30718 0.945249V4.72503H7.08696V0.945249H3.30718ZM8.0319 0.945249V4.72503H11.8117V0.945249H8.0319ZM4.25213 1.89019H6.14201V3.78008H4.25213V1.89019ZM8.97685 1.89019H10.8667V3.78008H8.97685V1.89019ZM3.30718 5.66997V9.44975H7.08696V5.66997H3.30718ZM8.0319 5.66997V9.44975H11.8117V5.66997H8.0319ZM4.25213 6.61491H6.14201V8.5048H4.25213V6.61491ZM8.97685 6.61491H10.8667V8.5048H8.97685V6.61491ZM3.30718 10.3947V14.1745H7.08696V10.3947H3.30718ZM8.0319 10.3947V14.1745H11.8117V10.3947H8.0319ZM4.25213 11.3396H6.14201V13.2295H4.25213V11.3396ZM8.97685 11.3396H10.8667V13.2295H8.97685V11.3396Z"/>'),
  pix:LA('<path d="M2.36246 2.36286V6.14264H3.3074V7.08758H4.25234V6.14264H6.14223V2.36286H2.36246ZM6.14223 6.14264V7.08758H7.08718V8.03253H5.19729V8.97747H2.36246V12.7572H6.14223V8.97747H8.97706V8.03253H8.03212V7.08758H9.92201V6.14264H10.867V7.08758H11.8119V6.14264H12.7568V2.36286H8.97706V6.14264H6.14223ZM11.8119 7.08758V8.03253H12.7568V7.08758H11.8119ZM11.8119 8.03253H10.867V8.97747H11.8119V8.03253ZM11.8119 8.97747V9.92242H12.7568V8.97747H11.8119ZM11.8119 9.92242H10.867V8.97747H9.92201V9.92242H7.55965V12.7572H8.50459V10.8674H10.3945V11.8123H11.3394V10.8674H11.8119V9.92242ZM10.3945 11.8123H9.44954V12.7572H10.3945V11.8123ZM10.867 8.03253V7.08758H9.92201V8.03253H10.867ZM5.19729 8.03253V7.08758H4.25234V8.03253H5.19729ZM3.3074 7.08758H2.36246V8.03253H3.3074V7.08758ZM7.08718 2.36286V4.25275H6.6147V5.19769H7.08718V5.67017H8.03212V4.25275H8.50459V3.30781H8.03212V2.36286H7.08718ZM3.3074 3.30781H5.19729V5.19769H3.3074V3.30781ZM9.92201 3.30781H11.8119V5.19769H9.92201V3.30781ZM3.77987 3.78028V4.72522H4.72482V3.78028H3.77987ZM10.3945 3.78028V4.72522H11.3394V3.78028H10.3945ZM3.3074 9.92242H5.19729V11.8123H3.3074V9.92242ZM3.77987 10.3949V11.3398H4.72482V10.3949H3.77987ZM11.8119 11.8123V12.7572H12.7568V11.8123H11.8119Z"/>'),
  copy:LA('<path d="M1.8897 1.88994V11.3394H5.197V10.3944H2.83464V2.83488H8.50431V3.30736H9.44925V1.88994H1.8897ZM5.66947 3.77983V13.2293H13.229V3.77983H5.66947ZM6.61442 4.72477H12.2841V12.2843H6.61442V4.72477Z"/>'),
  board:LA('<path d="M2.36238 3.30742V10.867H1.41743V11.8119H13.7017V10.867H12.7568V3.30742H2.36238ZM3.30732 4.25236H11.8118V10.867H3.30732V4.25236ZM10.0548 5.80266L8.03204 7.82543L6.48174 6.27513L6.14215 5.95031L5.80256 6.27513L4.38515 7.69255L5.06433 8.37173L6.14215 7.2939L7.69245 8.8442L8.03204 9.16903L8.37163 8.8442L10.734 6.48184L10.0548 5.80266ZM9.44946 9.44956L8.97699 9.92203L9.44946 10.3945H11.3393V9.44956H9.44946Z"/>'),
  wa:LA('<path fill-rule="evenodd" clip-rule="evenodd" d="M11.5775 3.54494C10.5107 2.47819 9.0933 1.88944 7.5836 1.88944C4.47193 1.88944 1.93793 4.4216 1.93793 7.53327C1.93609 8.52804 2.19632 9.49882 2.69094 10.3552L1.88995 13.2804L4.8835 12.4942C5.70664 12.9445 6.63682 13.1808 7.58176 13.1826H7.5836C10.6953 13.1826 13.2274 10.6505 13.2293 7.53696C13.2293 6.02911 12.6424 4.61169 11.5775 3.54494ZM7.5836 12.2285H7.58176C6.74017 12.2285 5.91334 12.0015 5.19356 11.5751L5.02192 11.4736L3.24461 11.9387L3.71893 10.2075L3.6082 10.0304C3.13757 9.28289 2.89026 8.41915 2.89026 7.53327C2.89026 4.94759 4.99608 2.84361 7.58545 2.84361C8.83861 2.84361 10.0161 3.3327 10.902 4.21858C11.7879 5.10631 12.2751 6.2838 12.2751 7.53696C12.2751 10.1245 10.1693 12.2285 7.5836 12.2285ZM10.1564 8.71445C10.0161 8.64431 9.32216 8.30288 9.19296 8.25674C9.06377 8.20875 8.96965 8.18661 8.87552 8.32687C8.7814 8.46898 8.51194 8.78643 8.42889 8.88055C8.34768 8.97283 8.26463 8.98575 8.12436 8.91562C7.98225 8.84548 7.52824 8.69599 6.98932 8.21429C6.57037 7.84148 6.28615 7.37824 6.20495 7.23797C6.12189 7.09586 6.19572 7.02019 6.26585 6.95006C6.33045 6.88731 6.40796 6.7858 6.47809 6.70275C6.54823 6.62154 6.57222 6.56248 6.62021 6.46836C6.66634 6.37423 6.64235 6.29118 6.60729 6.22105C6.57222 6.15092 6.28984 5.45513 6.17173 5.17275C6.0573 4.89776 5.94103 4.93652 5.85428 4.93098C5.77308 4.92729 5.67895 4.92729 5.58483 4.92729C5.4907 4.92729 5.33752 4.96235 5.20833 5.10447C5.07913 5.24473 4.71555 5.58617 4.71555 6.28011C4.71555 6.97405 5.22124 7.64585 5.29138 7.73997C5.36151 7.83225 6.28615 9.25705 7.70172 9.86794C8.03762 10.0137 8.2997 10.1005 8.50456 10.1651C8.8423 10.2721 9.15051 10.2574 9.39413 10.2223C9.66543 10.1817 10.2283 9.88086 10.3465 9.5505C10.4627 9.22199 10.4627 8.93961 10.4277 8.88055C10.3926 8.82149 10.2985 8.78643 10.1564 8.71445Z"/>'),
  mail:LA('<path d="M1.41757 3.77979V12.2843H13.7018V3.77979H1.41757ZM3.45511 4.72473H11.6643L7.55971 7.45621L3.45511 4.72473ZM2.36252 5.13814L7.29394 8.43068L7.55971 8.5931L7.82547 8.43068L12.7569 5.13814V11.3393H2.36252V5.13814Z"/>'),
  file:LA('<path d="M2.83452 1.41806V13.7023H12.284V4.53342L12.1511 4.38578L9.31624 1.55094L9.1686 1.41806H2.83452ZM3.77946 2.363H8.50418V5.19784H11.339V12.7574H3.77946V2.363ZM9.44913 3.04218L10.6598 4.25289H9.44913V3.04218ZM5.19688 6.14278V7.08773H9.9216V6.14278H5.19688ZM5.19688 8.03267V8.97761H9.9216V8.03267H5.19688ZM5.19688 9.92256V10.8675H9.9216V9.92256H5.19688Z"/>'),
  sign:LA('<path d="M2.83479 1.4172V13.7015H12.2842V4.53533L12.1421 4.39414L9.30729 1.55931L9.1661 1.4172H2.83479ZM3.77973 2.36214H8.50445V5.19698H11.3393V12.7565H3.77973V2.36214ZM9.4494 3.02379L10.6776 4.25203H9.4494V3.02379ZM4.72468 6.14192V7.08687H10.3943V6.14192H4.72468ZM6.37833 7.55934C5.95311 7.55934 5.62237 7.84319 5.43339 8.17392C5.2444 8.50465 5.19715 8.92969 5.19715 9.40216C5.19715 9.68565 5.29201 9.96858 5.33926 10.2521C5.15027 10.2993 4.96091 10.4412 4.72468 10.4412V11.3862C5.05541 11.3862 5.38614 11.3395 5.66962 11.245C5.71687 11.3395 5.71724 11.3867 5.81173 11.4812C6.00072 11.6702 6.28384 11.8116 6.61457 11.8116C7.37052 11.8116 7.84336 11.2917 8.17409 10.9137C8.22134 10.8192 8.26803 10.7718 8.31528 10.7245C8.31528 10.7718 8.3151 10.8194 8.36234 10.8666C8.40959 10.9611 8.45702 11.0554 8.55152 11.1499C8.64601 11.2444 8.83519 11.3391 8.97693 11.3391C9.26041 11.3391 9.44903 11.1503 9.54352 11.0558C9.63802 10.9613 9.73325 10.819 9.82775 10.7245C10.0167 10.5355 10.1583 10.3942 10.3473 10.3942V9.44923C9.78031 9.44923 9.35527 9.78033 9.11904 10.0638C9.11904 10.0166 9.1183 9.96895 9.07105 9.9217C9.0238 9.8272 8.9773 9.73308 8.8828 9.59134C8.78831 9.4496 8.6462 9.44923 8.50445 9.44923C8.12648 9.44923 7.98455 9.68583 7.84281 9.82757C7.70107 9.96931 7.55988 10.1581 7.46539 10.3471C7.1819 10.6778 6.99254 10.8666 6.61457 10.8666C6.56732 10.8666 6.56769 10.8196 6.52044 10.8196C6.56769 10.8196 6.56732 10.7725 6.61457 10.7725C7.13429 10.3473 7.55951 9.77977 7.55951 9.02382C7.55951 8.64584 7.4652 8.31529 7.27621 8.03181C7.08722 7.74833 6.75631 7.55934 6.37833 7.55934ZM6.33127 8.50428C6.47301 8.50428 6.47319 8.50391 6.52044 8.59841C6.56769 8.6929 6.61457 8.83464 6.61457 9.07088C6.61457 9.35436 6.47246 9.6384 6.23622 9.87464C6.23622 9.73289 6.14209 9.54372 6.14209 9.44923C6.14209 9.07125 6.18971 8.78813 6.2842 8.64639C6.33145 8.5519 6.33127 8.50428 6.33127 8.50428Z"/>'),
  group:LA('<path d="M5.43311 2.83512C4.52508 2.83512 3.77946 3.58074 3.77946 4.48877C3.77946 5.39681 4.52508 6.14243 5.43311 6.14243C6.34114 6.14243 7.08676 5.39681 7.08676 4.48877C7.08676 3.58074 6.34114 2.83512 5.43311 2.83512ZM9.68536 2.83512C8.77733 2.83512 8.03171 3.58074 8.03171 4.48877C8.03171 5.39681 8.77733 6.14243 9.68536 6.14243C10.5934 6.14243 11.339 5.39681 11.339 4.48877C11.339 3.58074 10.5934 2.83512 9.68536 2.83512ZM5.43311 3.78007C5.82991 3.78007 6.14182 4.09197 6.14182 4.48877C6.14182 4.88558 5.82991 5.19748 5.43311 5.19748C5.03631 5.19748 4.7244 4.88558 4.7244 4.48877C4.7244 4.09197 5.03631 3.78007 5.43311 3.78007ZM9.68536 3.78007C10.0822 3.78007 10.3941 4.09197 10.3941 4.48877C10.3941 4.88558 10.0822 5.19748 9.68536 5.19748C9.28856 5.19748 8.97665 4.88558 8.97665 4.48877C8.97665 4.09197 9.28856 3.78007 9.68536 3.78007ZM3.30699 5.66995C2.26792 5.66995 1.4171 6.52077 1.4171 7.55984C1.4171 8.08584 1.64226 8.56015 1.99292 8.90343C1.36358 9.32977 0.944626 10.0551 0.944626 10.8671H1.88957C1.88957 10.0791 2.51892 9.44973 3.30699 9.44973C4.09505 9.44973 4.7244 10.0791 4.7244 10.8671H5.66935C5.66935 10.0551 5.2504 9.32977 4.62105 8.90343C4.97171 8.56015 5.19687 8.08584 5.19687 7.55984C5.19687 6.52077 4.34606 5.66995 3.30699 5.66995ZM5.66935 10.8671C5.37405 11.2621 5.19687 11.7586 5.19687 12.2846H6.14182C6.14182 11.4965 6.77117 10.8671 7.55923 10.8671C8.3473 10.8671 8.97665 11.4965 8.97665 12.2846H9.9216C9.9216 11.7586 9.74442 11.2621 9.44912 10.8671C9.28856 10.6531 9.09477 10.4703 8.8733 10.3209C9.22396 9.97757 9.44912 9.50325 9.44912 8.97726C9.44912 7.93819 8.5983 7.08737 7.55923 7.08737C6.52017 7.08737 5.66935 7.93819 5.66935 8.97726C5.66935 9.50325 5.89451 9.97757 6.24517 10.3209C6.0237 10.4703 5.82991 10.6531 5.66935 10.8671ZM9.44912 10.8671H10.3941C10.3941 10.0791 11.0234 9.44973 11.8115 9.44973C12.5996 9.44973 13.2289 10.0791 13.2289 10.8671H14.1738C14.1738 10.0551 13.7549 9.32977 13.1255 8.90343C13.4762 8.56015 13.7014 8.08584 13.7014 7.55984C13.7014 6.52077 12.8506 5.66995 11.8115 5.66995C10.7724 5.66995 9.9216 6.52077 9.9216 7.55984C9.9216 8.08584 10.1468 8.56015 10.4974 8.90343C9.86807 9.32977 9.44912 10.0551 9.44912 10.8671ZM3.30699 6.6149C3.83483 6.6149 4.25193 7.032 4.25193 7.55984C4.25193 8.08768 3.83483 8.50479 3.30699 8.50479C2.77915 8.50479 2.36204 8.08768 2.36204 7.55984C2.36204 7.032 2.77915 6.6149 3.30699 6.6149ZM11.8115 6.6149C12.3393 6.6149 12.7564 7.032 12.7564 7.55984C12.7564 8.08768 12.3393 8.50479 11.8115 8.50479C11.2836 8.50479 10.8665 8.08768 10.8665 7.55984C10.8665 7.032 11.2836 6.6149 11.8115 6.6149ZM7.55923 8.03231C8.08708 8.03231 8.50418 8.44942 8.50418 8.97726C8.50418 9.5051 8.08708 9.9222 7.55923 9.9222C7.0314 9.9222 6.61429 9.5051 6.61429 8.97726C6.61429 8.44942 7.0314 8.03231 7.55923 8.03231Z"/>'),
  globe:LA('<path d="M7.55989 1.88949C4.43346 1.88949 1.89023 4.43272 1.89023 7.55916C1.89023 10.6856 4.43346 13.2288 7.55989 13.2288C10.6863 13.2288 13.2296 10.6856 13.2296 7.55916C13.2296 4.43272 10.6863 1.88949 7.55989 1.88949ZM7.55989 2.83444C8.49007 2.83444 9.35381 3.11128 10.0847 3.57267L9.70078 3.61697L9.78937 4.56191L9.28737 4.34044L8.87396 4.6948L8.94778 5.66927L9.96655 5.34444L11.2363 5.75786L10.9115 6.34845L10.1437 5.87598L9.3169 5.99409L8.50484 6.59945L8.04713 8.01686L8.96255 8.76987C8.96255 8.76987 9.90195 8.60745 9.95178 8.60745C10.0016 8.60745 10.3504 9.46381 10.3504 9.46381L9.59743 11.8262C8.98285 12.1196 8.2889 12.2839 7.55989 12.2839C7.4104 12.2839 7.26275 12.2673 7.11695 12.2543L6.60019 11.3537L7.10219 9.46381L5.19753 8.03163H3.44053L2.98282 7.10145L4.25259 6.09745L6.14248 5.1968L5.86195 3.94179L6.67401 3.76462L7.05789 4.29615L8.47531 4.03038L8.22431 2.93779L7.17601 2.86397C7.30151 2.85474 7.4307 2.83444 7.55989 2.83444ZM7.02836 2.86397L6.29013 3.17403L5.93577 3.11497C6.28459 2.98762 6.64633 2.90641 7.02836 2.86397ZM2.8647 7.92828L3.32241 8.45981V9.43428L4.2083 10.4088H4.75459L6.09818 12.0624C4.31534 11.4847 3.0142 9.86984 2.8647 7.92828Z"/>'),
  book:LA('<path d="M1.41746 2.83464V11.8116H6.14218C6.66264 11.8116 7.08712 12.2361 7.08712 12.7566H8.03207C8.03207 12.2361 8.45655 11.8116 8.97701 11.8116H13.7017V2.83464H8.97701C8.41411 2.83464 7.90657 3.08379 7.5596 3.47691C7.21262 3.08379 6.70509 2.83464 6.14218 2.83464H1.41746ZM2.3624 3.77958H6.14218C6.66264 3.77958 7.08712 4.20407 7.08712 4.72453H8.03207C8.03207 4.20407 8.45655 3.77958 8.97701 3.77958H12.7568V10.8667H8.97701C8.41411 10.8667 7.90657 11.1158 7.5596 11.5089C7.21262 11.1158 6.70509 10.8667 6.14218 10.8667H2.3624V3.77958ZM7.08712 5.66947V6.61442H8.03207V5.66947H7.08712ZM7.08712 7.55936V8.5043H8.03207V7.55936H7.08712ZM7.08712 9.44925V10.3942H8.03207V9.44925H7.08712Z"/>'),
  insta:LA('<path d="M5.41878 2.36236C3.74114 2.36236 2.36248 3.73917 2.36248 5.41866V9.70044C2.36248 11.3781 3.73929 12.7567 5.41878 12.7567H9.70056C11.3782 12.7567 12.7569 11.3799 12.7569 9.70044V5.41866C12.7569 3.74102 11.38 2.36236 9.70056 2.36236H5.41878ZM5.41878 3.3073H9.70056C10.8688 3.3073 11.8119 4.2504 11.8119 5.41866V9.70044C11.8119 10.8687 10.8688 11.8118 9.70056 11.8118H5.41878C4.25052 11.8118 3.30742 10.8687 3.30742 9.70044V5.41866C3.30742 4.2504 4.25052 3.3073 5.41878 3.3073ZM10.3502 4.34084C10.1121 4.34084 9.92203 4.53093 9.92203 4.76902C9.92203 5.0071 10.1121 5.19719 10.3502 5.19719C10.5883 5.19719 10.7784 5.0071 10.7784 4.76902C10.7784 4.53093 10.5883 4.34084 10.3502 4.34084ZM7.55967 4.72472C6.00014 4.72472 4.72484 6.00003 4.72484 7.55955C4.72484 9.11908 6.00014 10.3944 7.55967 10.3944C9.1192 10.3944 10.3945 9.11908 10.3945 7.55955C10.3945 6.00003 9.1192 4.72472 7.55967 4.72472ZM7.55967 5.66967C8.60981 5.66967 9.44956 6.50941 9.44956 7.55955C9.44956 8.6097 8.60981 9.44944 7.55967 9.44944C6.50953 9.44944 5.66978 8.6097 5.66978 7.55955C5.66978 6.50941 6.50953 5.66967 7.55967 5.66967Z"/>'),
  linkedin:LA('<path d="M3.54369 2.36203C2.89773 2.36203 2.36251 2.89726 2.36251 3.54321V11.5752C2.36251 12.2212 2.89773 12.7564 3.54369 12.7564H11.5757C12.2217 12.7564 12.7569 12.2212 12.7569 11.5752V3.54321C12.7569 2.89726 12.2217 2.36203 11.5757 2.36203H3.54369ZM3.54369 3.30698H11.5757C11.7104 3.30698 11.812 3.40849 11.812 3.54321V11.5752C11.812 11.71 11.7104 11.8115 11.5757 11.8115H3.54369C3.40896 11.8115 3.30745 11.71 3.30745 11.5752V3.54321C3.30745 3.40849 3.40896 3.30698 3.54369 3.30698ZM4.93158 4.11904C4.4831 4.11904 4.11952 4.48262 4.11952 4.9311C4.11952 5.37958 4.4831 5.74316 4.93158 5.74316C5.38006 5.74316 5.74364 5.37958 5.74364 4.9311C5.74364 4.48262 5.38006 4.11904 4.93158 4.11904ZM9.19859 6.27469C8.52126 6.27469 8.07093 6.64566 7.88453 6.99817H7.855V6.37805H6.52617V10.8665H7.91406V8.65182C7.91406 8.06677 8.03033 7.50017 8.75565 7.50017C9.46989 7.50017 9.47912 8.16089 9.47912 8.68135V10.8665H10.867V8.40082C10.867 7.1938 10.6105 6.27469 9.19859 6.27469ZM4.2524 6.37805V10.8665H5.65505V6.37805H4.2524Z"/>'),
  music:LA('<path d="M7.55916 1.88952C4.42718 1.88952 1.88949 4.42721 1.88949 7.55918C1.88949 10.6912 4.42718 13.2288 7.55916 13.2288C10.6911 13.2288 13.2288 10.6912 13.2288 7.55918C13.2288 4.42721 10.6911 1.88952 7.55916 1.88952ZM7.55916 2.83446C10.1836 2.83446 12.2839 4.93475 12.2839 7.55918C12.2839 10.1836 10.1836 12.2839 7.55916 12.2839C4.93472 12.2839 2.83443 10.1836 2.83443 7.55918C2.83443 4.93475 4.93472 2.83446 7.55916 2.83446ZM6.80615 5.0787C5.88705 5.0787 5.08606 5.1636 4.32567 5.40353C4.12451 5.44413 3.95656 5.59547 3.95656 5.876C3.95656 6.15653 4.16326 6.40384 4.44379 6.36324C4.56376 6.36324 4.64496 6.31894 4.72432 6.31894C5.36474 6.15838 6.08637 6.08271 6.80615 6.08271C8.20511 6.08271 9.64099 6.39461 10.6007 6.95383C10.7207 6.99443 10.7613 7.04242 10.8812 7.04242C11.1618 7.04242 11.3574 6.83571 11.398 6.55518C11.398 6.31525 11.278 6.16207 11.1175 6.08271C9.91783 5.40353 8.32508 5.0787 6.80615 5.0787ZM6.67327 6.83571C5.83353 6.83571 5.23555 6.95567 4.63573 7.11624C4.43641 7.1956 4.32567 7.31926 4.32567 7.55918C4.32567 7.75851 4.4844 7.95783 4.72432 7.95783C4.80553 7.95783 4.8406 7.95414 4.96056 7.91354C5.39981 7.79357 6.00332 7.72159 6.64374 7.72159C7.96334 7.72159 9.1113 8.04273 9.95105 8.56319C10.0304 8.60379 10.1116 8.63701 10.2316 8.63701C10.4715 8.63701 10.6302 8.43399 10.6302 8.19407C10.6302 8.0335 10.5546 7.87478 10.394 7.79542C9.35492 7.155 8.03347 6.83571 6.67327 6.83571ZM6.80615 8.56319C6.12697 8.56319 5.48286 8.63885 4.84244 8.79942C4.68187 8.84002 4.56191 8.95445 4.56191 9.15378C4.56191 9.31434 4.68741 9.4786 4.88674 9.4786C4.92734 9.4786 5.04361 9.43431 5.12297 9.43431C5.64343 9.31434 6.20264 9.24236 6.76186 9.24236C7.76033 9.24236 8.6739 9.48229 9.43428 9.92154C9.51549 9.96215 9.60592 9.99537 9.68528 9.99537C9.84585 9.99537 9.99903 9.8754 10.0396 9.71484C10.0396 9.51367 9.95289 9.43984 9.83293 9.36048C8.95258 8.84002 7.92458 8.56319 6.80615 8.56319Z"/>'),
  out:LA('<path d="M8.50459 2.36288V3.30783H11.1327L5.33016 9.11037L6.00934 9.78955L11.8119 3.987V6.61513H12.7568V2.36288H8.50459ZM2.36245 4.25277V12.7573H10.8669V6.61513L9.922 7.56007V11.8123H3.30739V5.19771H7.55964L8.50459 4.25277H2.36245Z"/>'),
  cal:LA('<path d="M4.25217 1.88982V2.36229H2.36228V12.7567H12.7567V2.36229H10.8668V1.88982H9.92184V2.36229H5.19712V1.88982H4.25217ZM3.30723 3.30724H4.25217V3.77971H5.19712V3.30724H9.92184V3.77971H10.8668V3.30724H11.8117V4.25218H3.30723V3.30724ZM3.30723 5.19712H11.8117V11.8117H3.30723V5.19712ZM6.14206 6.14207V7.08701H7.087V6.14207H6.14206ZM8.03195 6.14207V7.08701H8.97689V6.14207H8.03195ZM9.92184 6.14207V7.08701H10.8668V6.14207H9.92184ZM4.25217 8.03196V8.9769H5.19712V8.03196H4.25217ZM6.14206 8.03196V8.9769H7.087V8.03196H6.14206ZM8.03195 8.03196V8.9769H8.97689V8.03196H8.03195ZM9.92184 8.03196V8.9769H10.8668V8.03196H9.92184ZM4.25217 9.92184V10.8668H5.19712V9.92184H4.25217ZM6.14206 9.92184V10.8668H7.087V9.92184H6.14206ZM8.03195 9.92184V10.8668H8.97689V9.92184H8.03195Z"/>'),
  flag:LA('<path d="M2.36224 1.88986V13.2292H3.30718V9.44942H12.7566V1.88986H2.36224ZM3.30718 2.83481H4.7246V4.25222H6.14201V2.83481H7.55943V4.25222H8.97685V2.83481H10.3943V4.25222H11.8117V5.66964H10.3943V7.08706H11.8117V8.50447H10.3943V7.08706H8.97685V8.50447H7.55943V7.08706H6.14201V8.50447H4.7246V7.08706H3.30718V5.66964H4.7246V4.25222H3.30718V2.83481ZM4.7246 5.66964V7.08706H6.14201V5.66964H4.7246ZM6.14201 5.66964H7.55943V4.25222H6.14201V5.66964ZM7.55943 5.66964V7.08706H8.97685V5.66964H7.55943ZM8.97685 5.66964H10.3943V4.25222H8.97685V5.66964Z"/>'),
  clock:LA('<path d="M7.55951 1.88948C4.43308 1.88948 1.88985 4.43271 1.88985 7.55914C1.88985 10.6856 4.43308 13.2288 7.55951 13.2288C10.686 13.2288 13.2292 10.6856 13.2292 7.55914C13.2292 4.43271 10.686 1.88948 7.55951 1.88948ZM7.55951 2.83442C10.1747 2.83442 12.2842 4.94394 12.2842 7.55914C12.2842 10.1744 10.1747 12.2839 7.55951 12.2839C4.94431 12.2839 2.83479 10.1744 2.83479 7.55914C2.83479 4.94394 4.94431 2.83442 7.55951 2.83442ZM7.08704 3.77937V8.03162H10.3943V7.08667H8.03199V3.77937H7.08704Z"/>'),
  check:LA('<path d="M13.3623 2.96793L5.19744 11.1328L1.75725 7.69265L1.07807 8.37183L4.85785 12.1516L5.19744 12.4764L5.53703 12.1516L14.0415 3.64711L13.3623 2.96793Z"/>'),
  chev:LA('<path d="M3.26293 3.11512L2.92334 3.43995L1.07775 5.28554L0.752922 5.62513L7.55947 12.4317L14.366 5.62513L14.0412 5.28554L12.1956 3.43995L11.856 3.11512L7.55947 7.41167L3.26293 3.11512ZM3.24817 4.45872L7.21988 8.41567L7.55947 8.7405L7.89906 8.41567L11.8708 4.45872L13.0224 5.61037L7.55947 11.0881L2.09651 5.61037L3.24817 4.45872Z"/>'),
  x:LA('<path d="M3.41067 2.73137L2.73149 3.41055L6.88039 7.55944L2.73149 11.7083L3.41067 12.3875L7.55957 8.23862L11.7085 12.3875L12.3876 11.7083L8.23875 7.55944L12.3876 3.41055L11.7085 2.73137L7.55957 6.88026L3.41067 2.73137Z"/>'),
  plus:LA('<path d="M7.08716 2.36233V7.08705H2.36244V8.03199H7.08716V12.7567H8.0321V8.03199H12.7568V7.08705H8.0321V2.36233H7.08716Z"/>'),
  link:LA('<path d="M10.2762 1.88983C9.48624 1.88983 8.73693 2.20174 8.17956 2.76095L7.48561 3.4549C6.9264 4.01411 6.61449 4.76158 6.61449 5.55149C6.61449 5.92615 6.68647 6.29157 6.8212 6.62932L7.58897 5.86155C7.493 5.24881 7.6794 4.58994 8.15003 4.11931L8.84397 3.42537C9.22416 3.04517 9.73908 2.83478 10.2762 2.83478C10.8132 2.83478 11.3134 3.04517 11.6936 3.42537C12.4779 4.20974 12.4779 5.49059 11.6936 6.27496L10.9996 6.96891C10.6194 7.3491 10.1045 7.5595 9.56744 7.5595C9.46225 7.5595 9.35889 7.54842 9.25739 7.52997L8.48962 8.29773C8.82736 8.43246 9.19279 8.50444 9.56744 8.50444C10.3574 8.50444 11.1067 8.19254 11.664 7.63332L12.358 6.93938C12.9172 6.38016 13.2291 5.6327 13.2291 4.84278C13.2291 4.05287 12.9172 3.32017 12.358 2.76095C11.8006 2.20174 11.0661 1.88983 10.2762 1.88983ZM9.10974 5.33002L5.32996 9.1098L6.00914 9.78897L9.78892 6.0092L9.10974 5.33002ZM5.55143 6.61455C4.76152 6.61455 4.01221 6.92646 3.45484 7.48567L2.76089 8.17962C2.20168 8.73883 1.88977 9.4863 1.88977 10.2762C1.88977 11.0661 2.20168 11.7988 2.76089 12.358C3.31826 12.9173 4.05281 13.2292 4.84272 13.2292C5.63264 13.2292 6.38195 12.9173 6.93932 12.358L7.63326 11.6641C8.19248 11.1049 8.50438 10.3574 8.50438 9.5675C8.50438 9.19285 8.4324 8.82742 8.29768 8.48968L7.52991 9.25744C7.62588 9.87018 7.43947 10.5291 6.96885 10.9997L6.2749 11.6936C5.89471 12.0738 5.37979 12.2842 4.84272 12.2842C4.30566 12.2842 3.8055 12.0738 3.42531 11.6936C2.64093 10.9093 2.64093 9.62841 3.42531 8.84403L4.11925 8.15009C4.49944 7.76989 5.01436 7.5595 5.55143 7.5595C5.65663 7.5595 5.75998 7.57057 5.86149 7.58903L6.62926 6.82126C6.29152 6.68653 5.92609 6.61455 5.55143 6.61455Z"/>'),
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
  const b=[endOf(p),...all.map(s=>s.fin)].filter(Boolean).sort().pop();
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
  // Arrastar a barra muda as datas: meio move, pontas aumentam/diminuem (só no sistema).
  const dragBar=(el,lbl,s,commit)=>{
    if(!ed||!opt.onDates) return;
    el.classList.add('drag');
    el.append(h('i',{class:'tl-h l',title:'Arraste para mudar o início'}),h('i',{class:'tl-h r',title:'Arraste para mudar o fim'}));
    el.addEventListener('pointerdown',e=>{
      if(e.button!==0) return;
      e.preventDefault(); e.stopPropagation();
      const cl=e.target.classList, mode=cl.contains('l')?'l':cl.contains('r')?'r':'m';
      const dw=el.parentNode.getBoundingClientRect().width/D, x0=e.clientX; let dd=0;
      const calc=()=>{ let i=mode==='r'?s.ini:addDays(s.ini,dd), f=mode==='l'?s.fim:addDays(s.fim,dd);
        if(i>f){ if(mode==='l') i=f; else f=i; } return [i,f]; };
      const paint=()=>{ const [i,f]=calc(); el.style.left=pc(diffDays(a,i)); el.style.width=pc(diffDays(i,f)+1);
        lbl.style.left=pc(diffDays(a,f)+1); lbl.textContent=fmtShort(i)+' → '+fmtShort(f); };
      const mv=ev=>{ const n=Math.round((ev.clientX-x0)/dw); if(n!==dd){ dd=n; paint(); } };
      const end=ok=>()=>{ el.removeEventListener('pointermove',mv); el.removeEventListener('pointerup',up); el.removeEventListener('pointercancel',no);
        document.body.classList.remove('tl-dragging','mv','rs'); el.classList.remove('on');
        if(!ok){ dd=0; paint(); return; }
        if(dd){ const [i,f]=calc(); if(i!==s.ini||f!==s.fim) commit(i,f,mode==='m'?dd:0); } };
      const up=end(true), no=end(false);
      try{ el.setPointerCapture(e.pointerId); }catch(_){}
      el.classList.add('on'); document.body.classList.add('tl-dragging',mode==='m'?'mv':'rs');
      el.addEventListener('pointermove',mv); el.addEventListener('pointerup',up); el.addEventListener('pointercancel',no);
    });
  };
  const rowEl=(s,num,isSub,onTog,onDates)=>{
    const state=stageState(s,today);
    const box=ed
      ? h('input',{type:'checkbox',checked:s.done?'checked':null,'aria-label':'Concluir '+(isSub?'subetapa ':'etapa ')+num+': '+s.nome,onchange:onTog})
      : h('span',{class:'pj-tick'+(s.done?' on':''),html:s.done?IC.check:''});
    let bar=h('span',{class:'tl-nodate'},'sem data');
    if(s.ini&&s.fim){
      const b_=h('span',{class:'tl-bar '+state,style:'left:'+pc(Math.max(0,diffDays(a,s.ini)))+';width:'+pc(diffDays(s.ini,s.fim)+1),
          title:num+'. '+s.nome+' · '+fmtDate(s.ini)+' a '+fmtDate(s.fim)+' · '+STATE_L[state]+(ed&&opt.onDates?' · Arraste para mover; puxe as pontas para mudar início/fim':'')});
      // Finalização depois do prazo estimado: trecho listrado do prazo até a finalização.
      const over=s.fin&&s.fin>s.fim;
      const x_=over?h('span',{class:'tl-ext '+state,style:'left:'+pc(diffDays(a,s.fim)+1)+';width:'+pc(diffDays(s.fim,s.fin)),
          title:num+'. '+s.nome+' · prazo estimado '+fmtDate(s.fim)+' · finalização '+fmtDate(s.fin)+' ('+diffDays(s.fim,s.fin)+(diffDays(s.fim,s.fin)===1?' dia':' dias')+' além do prazo)'}):null;
      const endD=over?s.fin:s.fim;
      const l_=h('span',{class:'tl-dates',style:'left:'+pc(diffDays(a,endD)+1)},fmtShort(s.ini)+' → '+fmtShort(s.fim)+(s.fin&&s.fin!==s.fim?' · finalização '+fmtShort(s.fin):''));
      dragBar(b_,l_,s,onDates); bar=[b_,x_,l_];
    }
    return h('div',{class:'tl-row'+(isSub?' sub':'')+(s.done?' done':'')},
      h(ed?'label':'div',{class:'tl-lab'},box,h('span',{class:'tl-n'},num),h('span',{class:'tl-nm'},s.nome)),
      h('div',{class:'tl-track'},bar));
  };
  const rows=[];
  st.forEach((s,i)=>{
    rows.push(rowEl(s,String(i+1).padStart(2,'0'),false,()=>opt.onToggle&&opt.onToggle(s.id),(ini,fim,sh)=>opt.onDates(s.id,null,ini,fim,sh)));
    (s.sub||[]).forEach((x,j)=>rows.push(rowEl(x,(i+1)+'.'+(j+1),true,()=>opt.onToggleSub&&opt.onToggleSub(s.id,x.id),(ini,fim)=>opt.onDates(s.id,x.id,ini,fim,0))));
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
      all.some(s=>s.fin&&s.fim&&s.fin>s.fim)?h('span',null,h('i',{class:'tl-k ext'}),'Do prazo estimado até a finalização'):null,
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
  // Tudo feito (tarefas e subtarefas): some da página do cliente, mas continua no sistema.
  const kickAll=kick.length>0&&kick.every(k=>k.done&&(Array.isArray(k.sub)?k.sub:[]).every(y=>y.done));
  if(ed||(kick.length&&!kickAll)){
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
      h('div',{class:'pj-group-head'},h('h3',null,'Tarefas '+(p.cliente||'do cliente')),kick.length?h('span',{class:'pj-kick-count'},kd+' de '+kick.length+' feitas'):null,
        kickAll?h('span',{class:'pj-tag off',title:'Todas as tarefas foram feitas: esta seção não aparece mais na página do cliente'},'Oculto na página do cliente'):null),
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
/* Link amigável da página do cliente: gestao.rmnd.com.br/<cliente>/<projeto> (pede a senha do cliente). */
const slugify=s=>String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,60)||'projeto';
const SLUG_RE=/^[a-z0-9-]{1,80}\/[a-z0-9-]{1,80}$/;
/* Acesso do cliente por senha: a senha vira uma chave (SHA-256) e essa chave é o endereço
   do portal dele no Firestore (portal/<chave>). Sem a senha não dá para chegar aos dados. */
const PORTAL_RE=/^[0-9a-f]{64}$/;
const portalNorm=x=>String(x||'').trim().toLowerCase();
function portalHash(senha){
  const data=new TextEncoder().encode('remind-portal|'+portalNorm(senha));
  return crypto.subtle.digest('SHA-256',data).then(b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join(''));
}
function portalGen(){
  const c='abcdefghjkmnpqrstuvwxyz23456789', a=new Uint8Array(12); crypto.getRandomValues(a);
  const x=Array.from(a,v=>c[v%c.length]).join(''); return x.slice(0,4)+'-'+x.slice(4,8)+'-'+x.slice(8);
}
const portalUrl=()=>location.origin+'/acesso';
function portalField(d,o){
  o=o||{}; const say=o.toast||(()=>{});
  const upd=()=>{ const v=portalNorm(d.portalSenha);
    if(!v){ d.portalHash=''; d.portalHashFor=''; return; }
    portalHash(v).then(k=>{ if(portalNorm(d.portalSenha)===v){ d.portalHash=k; d.portalHashFor=v; } }); };
  const inp=h('input',{class:'input pj-pass-in',id:'pm-portal',value:d.portalSenha||'',autocomplete:'off',spellcheck:'false',placeholder:'Gere ou digite (mín. 8 caracteres)'});
  inp.addEventListener('input',()=>{ d.portalSenha=inp.value; upd(); });
  const gen=h('button',{type:'button',class:'btn-mini',onclick:()=>{
    if(portalNorm(d.portalSenha)&&!confirm('Gerar uma senha nova? A atual deixa de funcionar quando você salvar.')) return;
    d.portalSenha=portalGen(); inp.value=d.portalSenha; upd(); }},'Gerar senha');
  const cp=h('button',{type:'button',class:'btn-mini',onclick:()=>{
    const v=portalNorm(d.portalSenha); if(!v){ say('Gere ou digite a senha primeiro'); return; }
    const t='Acompanhe seu projeto com a REMIND®: '+portalUrl()+'\nSenha: '+v;
    (navigator.clipboard?navigator.clipboard.writeText(t):Promise.reject()).then(()=>say('Link e senha copiados'),()=>{ prompt('Copie o acesso:',t); }); }},'Copiar acesso');
  if(portalNorm(d.portalSenha)&&d.portalHashFor!==portalNorm(d.portalSenha)) upd();
  return h('div',{class:'field'},h('label',{class:'sec-label',for:'pm-portal'},'Senha da página do projeto'),
    h('div',{class:'pj-logo-row'},inp,gen,cp),
    h('p',{class:'m-note'},'O cliente entra em '+portalUrl().replace(/^https?:\/\//,'')+' com essa senha e vê só os projetos ativos dele. Vale depois de salvar o cadastro.'));
}
// Confere a senha antes de salvar o cliente. Devolve a mensagem de erro ou ''.
function portalCheck(d,id,all){
  const v=portalNorm(d.portalSenha); if(!v) return '';
  if(v.length<8) return 'A senha da página precisa ter pelo menos 8 caracteres';
  if(d.portalHashFor!==v||!PORTAL_RE.test(d.portalHash||'')) return 'Aguarde um instante e salve de novo';
  if(Object.entries(all||{}).some(([k,c])=>k!==id&&c&&c.portalHash===d.portalHash)) return 'Essa senha já é de outro cliente. Gere outra.';
  return '';
}
// Card de projeto na lista do cliente (quando ele tem mais de um projeto ativo).
function pubCard(x,go){
  return h('a',{class:'pj-card',href:'/'+x.slug,onclick:e=>{ if(e.metaKey||e.ctrlKey||e.shiftKey||e.button) return; e.preventDefault(); go(x); }},
    h('div',null,h('span',{class:'pj-label'},x.cliente||''),h('strong',{class:'pj-card-name'},x.nome||'Projeto')),
    h('div',{class:'pj-card-mid'},ring(x.prog||0,true),
      h('div',{class:'pj-card-info'},h('span',null,(x.done||0)+' de '+(x.total||0)+' etapas'),
        h('small',null,!x.total?'Cronograma em preparação':x.cur?'Agora: '+x.cur:'Todas concluídas'))),
    h('div',{class:'pj-card-foot'},h('span',{html:IC.cal,style:'display:flex'}),'Início '+fmtDate(x.inicio),
      x.late?h('span',{class:'pj-tag late'},'Etapa atrasada'):null));
}
window.PROJ_VIEW={page,h,SLUG_RE,PORTAL_RE,logoField,portalField,portalCheck,portalHash,portalNorm,pubCard,ring,fact,IC,fmtDate,diffDays,todayStr};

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

function saveLocal(){ try{ localStorage.setItem(LKEY,JSON.stringify({P,cfg})); }catch(e){} }
// O que vai para a página do cliente: só o necessário para ela.
function mirrorOf(p){
  return {cliente:p.cliente||'',nome:p.nome||'',inicio:p.inicio||'',fim:endOf(p),
    etapas:(p.etapas||[]).map(s=>({id:s.id,nome:s.nome||'',ini:s.ini||'',fim:s.fim||'',fin:s.fin||'',done:!!s.done,
      sub:(s.sub||[]).map(x=>({id:x.id,nome:x.nome||'',ini:x.ini||'',fim:x.fim||'',fin:x.fin||'',done:!!x.done}))})),
    links:{miro:p.links?.miro||'',proposta:p.links?.proposta||'',contrato:p.links?.contrato||'',grupo:p.links?.grupo||''},
    kickoff:(Array.isArray(p.kickoff)?p.kickoff:[]).map(k=>({id:k.id,text:k.text||'',done:!!k.done,
      sub:(Array.isArray(k.sub)?k.sub:[]).map(y=>({id:y.id,text:y.text||'',done:!!y.done}))})),
    recessos:(p.recessos||[]).map(r=>({ini:r.ini||'',fim:r.fim||'',nome:r.nome||''})),
    objetivo:p.objetivo||'',logo:((clientes[p.clienteId]||{}).logo)||p.logo||'',remind:{...DEFAULT_CFG,...cfg},atualizadoEm:nowIso()};
}
/* Portal do cliente: portal/<chave da senha> guarda a lista dos projetos ativos dele e,
   em portal/<chave>/projetos/<id>, o espelho de cada um. Projeto concluído sai do portal. */
const PK=cid=>{ const c=cid&&clientes[cid]; return c&&PORTAL_RE.test(c.portalHash||'')?c.portalHash:''; };
const pref=(H,id)=>pdb.collection('portal').doc(H).collection('projetos').doc(id);
function portalIndex(cid,list){
  const c=clientes[cid]||{}, today=todayStr();
  return {cliente:c.nome||c.razao||'',logo:c.logo||'',atualizadoEm:nowIso(),
    projetos:list.map(([id,p])=>{ const st=p.etapas||[], cur=st.find(x=>!x.done);
      return {id,slug:p.publicSlug||makeSlug(id,p),nome:p.nome||'',cliente:p.cliente||'',inicio:p.inicio||'',fim:endOf(p),
        prog:progressOf(p),done:st.filter(x=>x.done).length,total:st.length,cur:cur?cur.nome:'',late:st.some(x=>stageState(x,today)==='late')}; })};
}
function portalOps(b,cid){
  const H=PK(cid); if(!H) return;
  const mine=Object.entries(P).filter(([,p])=>p.clienteId===cid);
  b.set(pdb.collection('portal').doc(H),portalIndex(cid,mine.filter(([,p])=>p.status!=='inativo').sort(sortStart)));
  mine.forEach(([id,p])=>{ if(p.status!=='inativo') b.set(pref(H,id),mirrorOf(p)); else b.delete(pref(H,id)); });
}
// Senha trocada ou cliente excluído: apaga o portal antigo inteiro.
function dropPortal(H){
  return pdb.collection('portal').doc(H).collection('projetos').get().then(sn=>{
    const b=pdb.batch(); sn.docs.forEach(d=>b.delete(d.ref)); b.delete(pdb.collection('portal').doc(H)); return b.commit(); });
}
const allPortalOps=b=>[...new Set(Object.values(P).map(p=>p.clienteId).filter(PK))].forEach(cid=>portalOps(b,cid));
function makeSlug(id,p){
  const base=slugify(p.cliente)+'/'+slugify(p.nome);
  let s=base, n=2;
  while(Object.entries(P).some(([k,x])=>k!==id&&x.publicSlug===s)) s=base+'-'+(n++);
  return s;
}
function put(id,data){
  const old=P[id];
  data={...data,updatedAt:nowIso()}; P[id]=data; render();
  if(!pdb){ saveLocal(); return writing; }
  writing=writing.then(()=>{
    const b=pdb.batch();
    b.set(pdb.collection('projetos').doc(id),data);
    portalOps(b,data.clienteId);
    if(old&&old.clienteId&&old.clienteId!==data.clienteId&&PK(old.clienteId)){ b.delete(pref(PK(old.clienteId),id)); portalOps(b,old.clienteId); }
    return b.commit();
  }).catch(()=>toast('Não foi possível salvar. Tente de novo.'));
  return writing;
}
function del(id){
  const p=P[id]; delete P[id]; render();
  if(!pdb){ saveLocal(); return; }
  writing=writing.then(()=>{
    const b=pdb.batch(); b.delete(pdb.collection('projetos').doc(id));
    if(p&&PK(p.clienteId)){ b.delete(pref(PK(p.clienteId),id)); portalOps(b,p.clienteId); }
    return b.commit();
  }).catch(()=>toast('Não foi possível excluir.'));
}
function putCfg(next){
  cfg={...DEFAULT_CFG,...next}; render();
  if(!pdb){ saveLocal(); return; }
  writing=writing.then(()=>{
    const b=pdb.batch(); b.set(pdb.doc('meta/projetos'),cfg);
    allPortalOps(b);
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
  const esp=window.PJ_ESP?PJ_ESP.cards():[];   // projetos especiais (especial.js): só visualização, fora do Financeiro
  wrap.append(act.length||esp.length?h('div',{class:'pj-cards'},esp,act.map(([id,p])=>card(id,p)))
    :h('div',{class:'ed-empty'},'Nenhum projeto ativo. Crie o primeiro em "Novo projeto".'));
  if(ina.length){
    let open=false; try{ open=localStorage.getItem('remind-pj-inativos')==='1'; }catch(e){}
    const d=h('details',{class:'pj-inactive',open:open?'open':null},
      h('summary',null,h('span',{class:'chev',html:IC.chev}),'Concluídos',h('span',{class:'n'},ina.length)),
      h('div',{class:'pj-irow head'},h('span',null,'Cliente'),h('span',null,'Projeto'),h('span',null,'Progresso'),h('span',null,'Início'),h('span',null,'Final')),
      ina.map(([id,p])=>h('button',{type:'button',class:'pj-irow',onclick:()=>{ location.hash='#projetos/'+id; }},
        h('span',{class:'c'},p.cliente||'—'),h('span',{class:'nm'},p.nome||'Sem nome'),
        h('span',null,Math.round(progressOf(p)*100)+'%'),h('span',null,fmtDate(p.inicio)),h('span',null,fmtDate(endOf(p))))));
    d.addEventListener('toggle',()=>{ try{ localStorage.setItem('remind-pj-inativos',d.open?'1':'0'); }catch(e){} });
    wrap.append(d);
  }
  return wrap;
}

let espWait=0;
function render(){
  const nc=document.getElementById('nav-count-pj');
  if(nc){ const n=Object.values(P).filter(p=>p.status!=='inativo').length+(window.PJ_ESP?PJ_ESP.count():0); nc.textContent=n||''; }
  if(!loaded) return;
  const root=document.getElementById('pj-root'), act=document.getElementById('pj-actions'), back=document.getElementById('pj-back');
  const B=(label,cls,fn,icon)=>h('button',{type:'button',class:'btn '+(cls||''),onclick:fn},icon?h('span',{html:icon,'aria-hidden':'true',style:'display:flex'}):null,label);
  const keep=root.scrollTop;
  if(route&&window.PJ_ESP&&PJ_ESP.has(route)){
    back.hidden=false; act.replaceChildren(); PJ_ESP.render(route,root,act);
    root.scrollTop=keep; return;
  }
  if(route){
    const p=P[route];
    if(!p){
      if(!window.PJ_ESP&&espWait++<20){ setTimeout(render,50); return; }   // especial.js ainda carregando
      if(fromServer||!pdb){ toast('Projeto não encontrado'); location.hash='#projetos'; }
      return;
    }
    back.hidden=false;
    act.replaceChildren(
      B('Abrir página do cliente','',openClient,IC.out),
      B('Copiar link','',shareClient,IC.copy),
      B(p.status==='inativo'?'Reabrir projeto':'Concluir projeto','',toggleActive,p.status==='inativo'?null:IC.check),
      B('Editar projeto','btn-primary',()=>openM('info',route)));
    root.replaceChildren(page(p,cfg,{editable:true,
      onKickoff:list=>{ const q=P[route]; if(q) put(route,{...q,kickoff:list}); },onToggle:toggleStage,onToggleSub:toggleSubStage,onDates:setStageDates,onEditStages:()=>openM('etapas',route),onEditInfo:()=>openM('info',route),onEditRemind:()=>openM('remind')}));
    if(p.status==='inativo') root.firstChild.prepend(h('div',{class:'banner travado'},h('strong',null,'Projeto concluído'),h('p',null,'Ele fica na lista de concluídos. Use "Reabrir projeto" para voltar aos ativos.')));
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
// Datas mudadas arrastando a barra no cronograma. Mover a etapa inteira leva as subetapas junto.
function setStageDates(sid,xid,ini,fim,shift){
  const p=P[route]; if(!p) return;
  const mv=x=>shift&&x.ini&&x.fim?{...x,ini:addDays(x.ini,shift),fim:addDays(x.fim,shift)}:x;
  const etapas=(p.etapas||[]).map(s=>s.id!==sid?s
    :xid?{...s,sub:(s.sub||[]).map(x=>x.id===xid?{...x,ini,fim}:x)}
    :{...s,ini,fim,sub:(s.sub||[]).map(mv)});
  const next={...p,etapas}; const last=stagesEnd(next); if(last) next.fim=last;
  put(route,next); toast((xid?'Subetapa':'Etapa')+': '+fmtShort(ini)+' → '+fmtShort(fim));
}
function toggleActive(){
  const p=P[route]; if(!p) return;
  const ina=p.status==='inativo';
  put(route,{...p,status:ina?'ativo':'inativo'});
  toast(ina?'Projeto reaberto':'Projeto concluído');
}
function clientLink(slug){ return new URL('/'+slug,location.href).href; }
// Garante o link do projeto (cria na primeira vez). Devolve {url, ready, senha, H} ou null.
function ensurePublic(){
  const p=P[route]; if(!p) return null;
  if(!pdb){ toast('A página do cliente só funciona com o sistema online'); return null; }
  const c=p.clienteId&&clientes[p.clienteId];
  if(!c){ toast('Escolha um cliente do cadastro em "Editar informações" para ter a página do cliente'); return null; }
  if(!PK(p.clienteId)){ toast('Defina a senha da página no cadastro do cliente (módulo Cadastro)'); return null; }
  if(p.status==='inativo'){ toast('Projeto concluído não aparece para o cliente. Reabra para mostrar.'); return null; }
  let next=p;
  if(!next.publicSlug) next={...next,publicSlug:makeSlug(route,next)};
  const ready=next!==p?put(route,next):Promise.resolve();
  return {url:clientLink(next.publicSlug),ready,fresh:next!==p,senha:portalNorm(c.portalSenha),H:PK(p.clienteId)};
}
function openClient(){
  const r=ensurePublic(); if(!r) return;
  r.url+='#k='+r.H;   // abre já logado (só nesta aba do navegador da Remind)
  if(!r.fresh){ window.open(r.url,'_blank','noopener'); return; }
  // Primeira vez: abre a aba já (evita bloqueio de pop-up) e carrega quando o link estiver gravado.
  const w=window.open('','_blank'); if(w) w.opener=null;
  r.ready.then(()=>{ if(w) w.location.href=r.url; else window.open(r.url,'_blank','noopener'); });
}
function shareClient(){
  const r=ensurePublic(); if(!r) return;
  const t='Acompanhe seu projeto com a REMIND®: '+r.url+'\nSenha: '+r.senha;
  const done=()=>toast('Link e senha da página do cliente copiados');
  (navigator.clipboard?navigator.clipboard.writeText(t):Promise.reject()).then(done,()=>{ prompt('Copie o link e a senha:',t); });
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
              h('option',{value:'ativo',selected:d.status!=='inativo'?'selected':null},'Em andamento'),
              h('option',{value:'inativo',selected:d.status==='inativo'?'selected':null},'Concluído'));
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
      d.rows.length?h('div',{class:'pj-erow head'},h('span'),h('span',null,'Etapa'),h('span',null,'Início'),h('span',null,'Prazo estimado'),h('span',null,'Finalização'),h('span')):null,
      d.rows.flatMap((s,i)=>{
        const nm=h('input',{class:'input nm-in',value:s.nome,placeholder:'Nome da etapa','aria-label':'Nome da etapa '+(i+1)}); nm.addEventListener('input',()=>{ s.nome=nm.value; });
        const a=h('input',{class:'input',type:'date',value:s.ini||'','aria-label':'Início da etapa '+(i+1)}); a.addEventListener('input',()=>{ s.ini=a.value; });
        const b=h('input',{class:'input',type:'date',value:s.fim||'','aria-label':'Prazo estimado da etapa '+(i+1)}); b.addEventListener('input',()=>{ s.fim=b.value; });
        const c=h('input',{class:'input',type:'date',value:s.fin||'','aria-label':'Finalização da etapa '+(i+1)}); c.addEventListener('input',()=>{ s.fin=c.value; });
        const subs=s.sub||(s.sub=[]);
        const subRows=subs.map((x,j)=>{
          const sn=h('input',{class:'input nm-in',value:x.nome||'',placeholder:'Nome da subetapa','aria-label':'Nome da subetapa '+(i+1)+'.'+(j+1)}); sn.addEventListener('input',()=>{ x.nome=sn.value; });
          const sa=h('input',{class:'input',type:'date',value:x.ini||'','aria-label':'Início da subetapa '+(i+1)+'.'+(j+1)}); sa.addEventListener('input',()=>{ x.ini=sa.value; });
          const sb=h('input',{class:'input',type:'date',value:x.fim||'','aria-label':'Prazo estimado da subetapa '+(i+1)+'.'+(j+1)}); sb.addEventListener('input',()=>{ x.fim=sb.value; });
          const sc=h('input',{class:'input',type:'date',value:x.fin||'','aria-label':'Finalização da subetapa '+(i+1)+'.'+(j+1)}); sc.addEventListener('input',()=>{ x.fin=sc.value; });
          return h('div',{class:'pj-erow sub'},h('span',{class:'pj-erow-n'},(i+1)+'.'+(j+1)),sn,sa,sb,sc,h('div',{class:'pj-erow-act'},
            h('button',{type:'button',class:'icon-btn','aria-label':'Remover subetapa '+(i+1)+'.'+(j+1),title:'Remover',html:IC.x,onclick:()=>{ subs.splice(j,1); renderM(); }})));
        });
        const addSub=()=>{ subs.push({id:'s'+newId().slice(1),nome:'',ini:s.ini||'',fim:s.fim||'',done:false}); renderM();
          const ins=document.querySelectorAll('.pj-erow[data-i="'+i+'"] ~ .pj-erow.sub .nm-in'); const el=ins[subs.length-1]; if(el) el.focus(); };
        return [h('div',{class:'pj-erow','data-i':i},stageGrip(d,i),nm,a,b,c,h('div',{class:'pj-erow-act'},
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
      h('div',{class:'fields two'},
        F('LinkedIn','linkedin',inp(d,'linkedin',{type:'url',placeholder:'https://www.linkedin.com/company/…'})),
        F('Playlist no Spotify','playlist',inp(d,'playlist',{type:'url',placeholder:'https://open.spotify.com/playlist/…'}))),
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
  const clean=x=>({id:x.id,nome:(x.nome||'').trim(),ini:x.ini||'',fim:x.fim||'',fin:x.fin||'',done:!!x.done,doneAt:x.doneAt||null});
  const rows=M.draft.rows.map(s=>({...clean(s),sub:(s.sub||[]).map(clean).filter(x=>x.nome)})).filter(s=>s.nome);
  const bad=x=>x.ini&&x.fim&&x.fim<x.ini;
  if(rows.some(s=>bad(s)||s.sub.some(bad))){ toast('Alguma etapa ou subetapa termina antes de começar'); return; }
  const badF=x=>x.ini&&x.fin&&x.fin<x.ini;
  if(rows.some(s=>badF(s)||s.sub.some(badF))){ toast('Alguma finalização está antes do início da etapa'); return; }
  const recessos=(M.draft.recessos||[]).filter(r=>r.ini).map(r=>({id:r.id||('r'+newId().slice(1)),ini:r.ini,fim:r.fim&&r.fim>=r.ini?r.fim:r.ini,nome:(r.nome||'').trim()}))
    .sort((x,y)=>x.ini<y.ini?-1:1);
  const next={...p,etapas:rows,recessos};
  const last=stagesEnd(next); if(last) next.fim=last;
  put(M.id,next); closeM(); toast('Etapas salvas');
}
function saveRemind(){
  const d=M.draft;
  putCfg({whatsapp:d.whatsapp.trim(),waVick:d.waVick.trim(),waDan:d.waDan.trim(),site:d.site.trim(),biblioteca:d.biblioteca.trim(),insta:d.insta.trim(),linkedin:(d.linkedin||'').trim(),playlist:d.playlist.trim()});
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
A.pjRender=()=>render();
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
    if(!snap.metadata.fromCache){ fromServer=true; note.textContent=''; migrate(); }
    loaded=true; render();
  },()=>{ note.textContent='Não foi possível carregar os projetos'; });
  db.doc('meta/projetos').onSnapshot(s=>{ if(s.exists) cfg={...DEFAULT_CFG,...s.data()}; render(); },()=>{});
  let cliFirst=true, cliServer=false, migrated=false;
  // Uma vez por navegador: apaga as páginas abertas antigas (sem senha) e monta os portais.
  function migrate(){
    if(migrated||!fromServer||!cliServer) return; migrated=true;
    try{ if(localStorage.getItem('remind-portal-v1')) return; }catch(e){}
    writing=writing.then(()=>db.collection('projetosPublic').get()).then(sn=>{
      const b=db.batch(); sn.docs.forEach(d=>b.delete(d.ref)); allPortalOps(b); return b.commit();
    }).then(()=>{ try{ localStorage.setItem('remind-portal-v1','1'); }catch(e){} }).catch(()=>{});
  }
  db.collection('clientes').onSnapshot(snap=>{
    const n={}; snap.docs.forEach(d=>{ n[d.id]=d.data(); });
    const prev=clientes, first=cliFirst; clientes=n; cliFirst=false;
    if(!snap.metadata.fromCache){ cliServer=true; migrate(); }
    if(first) return;
    const keys=['portalHash','logo','nome','razao'];
    const changed=[...new Set([...Object.keys(prev),...Object.keys(n)])].filter(id=>keys.some(k=>((prev[id]||{})[k]||'')!==((n[id]||{})[k]||'')));
    if(!changed.length) return;
    writing=writing.then(()=>{
      const olds=changed.map(id=>(prev[id]||{}).portalHash).filter((H,i)=>PORTAL_RE.test(H||'')&&H!==((n[changed[i]]||{}).portalHash||''));
      return Promise.all(olds.map(dropPortal)).then(()=>{ const b=db.batch(); changed.forEach(id=>portalOps(b,id)); return b.commit(); });
    }).catch(()=>{});
  },()=>{});
});
})();
