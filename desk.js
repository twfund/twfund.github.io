/* finance-desk-web: the shared engine (tables, figures, charts, lookup, address, calendar, PDF).
   Page code stays in app.js and talks to it through window.Desk. */
(function(){
'use strict';
const $ = id => document.getElementById(id);
let CFG = {}, DAYS = [], DAY = '', cur = '';
const GLOSS = {}, RENDER = {}, HEAD_TIP = {}, byRange = t => (CFG.byRange||[]).includes(t);
const WEEK = '日一二三四五六', pad2 = n => String(n).padStart(2,'0');
// ---------- figures ----------
const esc = s => String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const minusOf = t => String(t).replace(/-(?=[\d.])/g, '−');
const fN = (v,d=4) => v==null||isNaN(v) ? '–' : minusOf(Number(v).toFixed(d));
const fI = v => v==null||isNaN(v) ? '–' : minusOf(Number(v).toLocaleString('zh-TW'));
const f2 = (v,d=2) => v==null||isNaN(v) ? '–' : minusOf(Number(v).toLocaleString('zh-TW',{minimumFractionDigits:d,maximumFractionDigits:d}));   // amounts: thousands separators
const fChg = (v,d=2) => v==null||isNaN(v) ? '–' : `<span class="${v>0?'up':v<0?'down':''}">${v>0?'+':''}${f2(v,d)}</span>`;   // red up, green down
const toBp = v => v==null||isNaN(v) ? null : Math.round(v*100*100)/100;   // percentage points -> bp
const sum = (rows,k) => rows.reduce((a,r)=>a+(r[k]||0),0);
const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
if(window.Chart && matchMedia('(prefers-reduced-motion: reduce)').matches) Chart.defaults.animation = false;
// ---------- notes and glossary ----------
function noteSet(el, short, full){
  if(!el) return;
  const o = !!full && el.classList.contains('open');   // keep it open across re-renders
  el.classList.toggle('open', o);
  el.innerHTML = short + (full ? ` <button type="button" class="nmore" aria-expanded="${o}">${o ? '收合 ▴' : '說明 ▸'}</button><span class="nfull">${full}</span>` : '');
  addTi(el);
}
// give hand-written .tip spans (static HTML, note texts) their small ⓘ
function addTi(root){
  root.querySelectorAll('.tip').forEach(t => { t.tabIndex = 0; if(!t.querySelector('.ti')) t.insertAdjacentHTML('beforeend', '<i class="ti">ⓘ</i>'); });
}
(function(){
  const box = document.createElement('div'); box.id = 'tipBox'; document.body.appendChild(box);
  let cur = null, pinned = false;
  const show = t => {
    const k = t.dataset.tip, txt = GLOSS[k]; if(!txt) return;
    cur = t; box.innerHTML = `<b>${esc(k)}</b>${esc(txt)}`; box.style.display = 'block';
    const r = t.getBoundingClientRect(), bw = box.offsetWidth, bh = box.offsetHeight;
    let x = Math.min(Math.max(8, r.left), window.innerWidth - bw - 8);
    let y = r.bottom + 6; if(y + bh > window.innerHeight - 8) y = Math.max(8, r.top - bh - 6);
    box.style.left = x + 'px'; box.style.top = y + 'px';
  };
  const hide = () => { box.style.display = 'none'; cur = null; pinned = false; };
  document.addEventListener('mouseover', e => { if(pinned) return; const t = e.target.closest && e.target.closest('.tip'); if(t){ if(t!==cur) show(t); } else if(cur) hide(); });
  document.addEventListener('click', e => {
    const b = e.target.closest('.nmore');
    if(b){ const n = b.closest('.note'); const o = n.classList.toggle('open'); b.textContent = o ? '收合 ▴' : '說明 ▸'; b.setAttribute('aria-expanded', o); return; }
    const t = e.target.closest('.tip');
    // inside a sortable header only the ⓘ opens the tip; the label still sorts
    if(t && (e.target.closest('.ti') || !t.closest('th'))){
      e.stopPropagation(); e.preventDefault();
      if(pinned && cur===t) hide(); else { show(t); pinned = true; }
      return;
    }
    if(cur) hide();
  }, true);
  window.addEventListener('scroll', () => { if(cur) hide(); }, true);
  document.addEventListener('keydown', e => { if(e.key==='Escape' && cur) hide(); });
  document.querySelectorAll('p.note[data-short]').forEach(p => noteSet(p, p.dataset.short, p.innerHTML));
  addTi(document);
})();
// ---------- date and range ----------
const todayIso = (()=>{ const n = new Date(); return `${n.getFullYear()}-${pad2(n.getMonth()+1)}-${pad2(n.getDate())}`; })();
const selRange = $('selRange'), selDateIn = $('selDateIn'), dFrom = $('dFrom'), dTo = $('dTo');
const lastDay = () => DAYS[DAYS.length-1];
// a date without data becomes the latest day before it that has data, and the page says so
function applyDate(){
  const v = selDateIn.value || lastDay(), c = DAYS.filter(d=>d<=v), eff = c.length ? c[c.length-1] : DAYS[0];
  DAY = eff; selDateIn.value = eff; $('dateNote').textContent = eff===v ? '' : `（${v} 沒有資料或尚未更新，已改為前一個有資料的日期 ${eff}）`;
}
// the same day n months earlier; a month without that day gives its last day
function monthsBack(d, n){ const m = +d.slice(0,4)*12 + (+d.slice(5,7)) - 1 - n, y = Math.floor(m/12), k = m - y*12; return `${y}-${pad2(k+1)}-${pad2(Math.min(+d.slice(8,10), new Date(Date.UTC(y, k+1, 0)).getUTCDate()))}`; }
function rangeDays(){   // the days (ISO) of the chosen range
  const v = selRange.value;
  if(v==='custom'){ let a = dFrom.value, b = dTo.value; if(a && b && a > b) [a,b] = [b,a]; return DAYS.filter(d=>(!a||d>=a) && (!b||d<=b)); }
  if(v==='ytd') return DAYS.filter(d=>d>=DAY.slice(0,4)+'-01-01' && d<=DAY);
  if(v.endsWith('d')) return DAYS.filter(d=>d<=DAY).slice(-parseInt(v,10));
  const s = monthsBack(DAY, +v); return DAYS.filter(d=>d>s && d<=DAY);
}
// trend charts: a single day would be one dot, so they show the month up to it
const trendDays = () => { const r = rangeDays(); if(r.length!==1) return r; const s = monthsBack(r[0], 1); return DAYS.filter(d=>d>s && d<=r[0]); };
const monthly = () => { const v = selRange.value; if(v==='custom' || v==='ytd'){ const r = rangeDays(); return r.length > 1 && (new Date(r[r.length-1]) - new Date(r[0]))/864e5 > 190; } return /^\d+$/.test(v) && +v > 6; };
// volume charts: one group a day, or a month when the range is longer than half a year: [{key, days}]
function groupDays(days){ const m = new Map(), mo = monthly(); days.forEach(d=>{ const k = mo ? d.slice(0,7) : d; if(!m.has(k)) m.set(k,[]); m.get(k).push(d); }); return [...m].map(([key,days])=>({key,days})); }
function rangeLabel(){ const r = rangeDays(); if(!r.length) return '區間內無資料'; if(r.length===1) return `${r[0]}（單日）`;
  return `${selRange.value==='custom' ? '' : selRange.selectedOptions[0].text + '：'}${r[0]} 至 ${r[r.length-1]}（${r.length} 個${CFG.dayWord||'交易日'}）`; }
const periodText = rangeLabel;
function syncCustom(){ const on = selRange.value==='custom'; $('customRange').style.display = on ? 'flex' : 'none';
  if(on && !dTo.value){ dTo.value = DAY; const s = monthsBack(DAY, 1); dFrom.value = s < DAYS[0] ? DAYS[0] : s; } }
const setDate = d => { selDateIn.value = d; selDateIn.onchange(); };
const setRange = v => { selRange.value = v; selRange.onchange(); };
// ---------- tables ----------
const tipT = (k, label) => `<span class="tip" tabindex="0" data-tip="${k}">${label||k}\u2060<i class="ti">ⓘ</i></span>`;
const headTip = (t, label) => HEAD_TIP[t] ? tipT(HEAD_TIP[t], label||t) : label||t;
// column title -> [name, unit]: the unit goes on a small second line. 金額(億) / 利率% / {t:'金額', u:'億'}
const headParts = (c, yr) => { const t = c.t; let m; if(c.u) return [t, c.u];
  if((m = /^(.+)[(（]([^)）]+)[)）]$/.exec(t))) return [m[1], m[2]]; if((m = /^(.+)%$/.exec(t))) return [m[1], '%'];
  return [t, yr ? '年' : '']; };
const thWrap = s => s.length<5 || /[<&]/.test(s) ? s : s.replace(/殖利率|得標利率|利率|得標|區間|漲跌|天數|檔數|筆數|金額|面額|總額|額度|比重|評等|債券|百元價|決議日|\//g, (w,i)=> w==='/' ? '/<wbr>' : i<2 ? w : '<wbr>'+w);
function figs(items, bar){
  return `<div class="figs" style="--c:${items.length}">` + items.map(x=>`<div><span>${x.c ? `<i class="dot" style="background:${x.c}"></i>` : ''}${x.k}</span><b>${x.v}${x.u ? `<small>${x.u}</small>` : ''}</b><i>${x.s||''}</i></div>`).join('') + '</div>'
    + (bar && bar.some(b=>b[0]>0) ? `<div class="sbar big" aria-hidden="true">${bar.map(b=>`<i style="width:${Math.max(0, Math.min(100, b[0]))}%${b[1] ? `;background:${b[1]}` : ''}"></i>`).join('')}</div>` : '');
}
const pctOf = (a, b) => b > 0 ? a/b*100 : 0;
const pctTxt = (a, b) => b > 0 ? `占 ${fN(a/b*100,1)}%` : '–';
// cols: {k,t,u unit,f(v,row) -> html,l left,c centre,g shared heading,em bold,dim grey,fx stays while scrolling sideways,b bar (true / 'net'),sv(row) sort value}
// opt: {sort,sortDir,noSort,limit,rowClass(row),onClick(row),empty,after(el,rows)}; a row with _sum:true is the total
function table(el, cols, rows, opt={}){
  const st = el._sort || (opt.sort ? {k:opt.sort, dir:opt.sortDir||-1} : null);
  let data = rows.slice();
  const tot = st ? data.filter(r=>r._sum) : []; if(st) data = data.filter(r=>!r._sum);   // totals stay at the bottom whatever the order
  if(st){ const c = cols.find(c=>c.k===st.k); if(c){ const g = c.sv || (r=>r[c.k]); data.sort((a,b)=>{ const x=g(a), y=g(b); if(x==null) return 1; if(y==null) return -1; return (x<y?-1:x>y?1:0)*st.dir; }); } }
  const lim = (opt.limit ? data.slice(0,opt.limit) : data).concat(tot);
  const srt = opt.sortable!==false && !opt.noSort, plain = x => String(x).replace(/<[^>]*>/g,'').trim();
  // cells first: a column of "9.46 年" becomes plain figures with 年 in the header
  const cell = lim.map(r=>cols.map(c=>{ const x = c.f ? c.f(r[c.k],r) : esc(r[c.k]); return x==null ? '' : String(x); }));
  const yrs = cols.map((c,i)=>!c.l && cell.some(q=>/^[\d.,]+ 年$/.test(q[i])) && cell.every(q=>!plain(q[i]) || /^([\d.,]+ 年|–)$/.test(plain(q[i]))));
  // columns that share a first word (等殖 檔數, 等殖 面額 …) get that word as a heading above them
  const parts = cols.map((c,i)=>{ const [name, unit] = headParts(c, yrs[i]); return {g:c.g||'', name, unit}; });
  const grouped = parts.some((q,i)=>i && q.g && q.g===parts[i-1].g), units = parts.some(q=>q.unit);
  const edge = parts.map((q,i)=>grouped && i>0 && q.g!==parts[i-1].g);   // a hairline where a group starts or ends
  const cls = (c,i) => (i===fx ? fw : '') + (c.l ? 'l ' : '') + (c.c && !yrs[i] ? 'c ' : '') + (edge[i] ? 'gs ' : '');
  const th = (c,i,span) => { const q = parts[i], on = srt && st && st.k===c.k, inU = units && !c.l && !(c.c && !yrs[i]), so = srt ? `<i class="so${on?' on':''}">${on && st.dir>0 ? '▲' : '▼'}</i>` : '';   // figures: the arrow stands before the unit, so it never reaches the next column
    return `<th scope="col" class="${cls(c,i)}${srt?'s':''}" data-k="${c.k}"${span?' rowspan="2"':''}${srt?` tabindex="0" aria-sort="${on?(st.dir>0?'ascending':'descending'):'none'}"`:''}><span class="hm">${headTip(c.t, thWrap(q.name))}${inU?'':so}</span>${units?`<span class="hu">${inU?so:''}${q.unit||(inU?'':'&nbsp;')}</span>`:''}</th>`; };
  const fx = (()=>{ const i = cols.findIndex(c=>c.fx); return i < 0 ? 0 : i; })(), fw = cell.some(q=>q[fx] && plain(q[fx]).length > 7) ? 'fx fw ' : 'fx ';   // fw: long names, which may wrap on a phone
  const barMax = cols.map(c=>c.b ? Math.max(...lim.filter(r=>!r._sum).map(r=>Math.abs(r[c.k]||0)), opt.barTop||0) : 0);
  // figures of a bar column share one width, so every bar starts at the same place
  const barW = cols.map(c=>c.b ? Math.max(...lim.map(r=>String(c.f ? c.f(r[c.k],r) : r[c.k]??'').replace(/<[^>]*>/g,'').length), 0) : 0);
  const barred = (c,i,r,x) => !c.b || r._sum || !(barMax[i] > 0) || r[c.k]==null ? x : `<span class="bc"><i class="${c.b==='net' ? (r[c.k]<0?'dn':'up') : ''}" style="width:${Math.abs(r[c.k])/barMax[i]*100}%"></i></span><span class="bn" style="min-width:${barW[i]}ch">${x}</span>`;
  let h = `<table${cols.length>13?' class="wide"':''}><thead>`;
  if(grouped){ h += '<tr class="g1">'; for(let i=0;i<cols.length;i++){ const g = parts[i].g; if(!g){ h += th(cols[i],i,true); continue; } let n = 1; while(i+n<cols.length && parts[i+n].g===g) n++;
      h += `<th scope="colgroup" colspan="${n}" class="hg${edge[i]?' gs':''}">${g}</th>`; i += n-1; }
    h += '</tr><tr class="g2">' + cols.map((c,i)=>parts[i].g ? th(c,i,false) : '').join('') + '</tr>'; }
  else h += '<tr>' + cols.map((c,i)=>th(c,i,false)).join('') + '</tr>';
  h += '</thead><tbody>';
  if(!lim.length) h += `<tr><td colspan="${cols.length}" class="empty">${opt.empty || '沒有符合條件的資料'}</td></tr>`;
  lim.forEach((r,j)=>{ const rc = r._sum ? 'sum' : (opt.rowClass ? opt.rowClass(r) : ''); h += '<tr' + (rc?` class="${rc}"`:'') + '>' + cols.map((c,i)=>{ const x = yrs[i] ? cell[j][i].replace(/ 年$/,'') : cell[j][i], v = plain(x);
    const q = /^(–|[+−-]?0(\.0+)?%?)$/.test(v) ? ' nil' : '';   // no figure, or zero: written quietly so that the real figures stand out
    return `<td class="${cls(c,i)}${c.em?'em':c.dim?'dim':''}${q}${v.includes(' → ')?' chain':''}">${barred(c,i,r,x)}</td>`; }).join('') + '</tr>'; });
  h += '</tbody></table>';
  el.innerHTML = h;
  if(opt.onClick && lim.length){
    el.querySelectorAll(':scope > table > tbody > tr').forEach((tr,i)=>{ const r = lim[i]; if(!r || r._sum) return; tr.classList.add('click'); if(r.code) tr.dataset.code = r.code; tr.tabIndex = 0; tr.onclick = ()=>opt.onClick(r); });
  }
  if(!opt.noSort){
    el.querySelectorAll(':scope > table > thead th.s').forEach(th=>th.onclick=()=>{ const k=th.dataset.k; const cur=el._sort||st; el._sort = {k, dir: cur&&cur.k===k ? -cur.dir : -1}; table(el,cols,rows,opt); });
  }
  if(opt.after) opt.after(el, lim); // runs after every render, including a re-sort
}
// ---------- charts ----------
const charts = {};
const OPT = {}, optOf = id => OPT[id] || {};
if(window.Chart){ Chart.defaults.font.family = '"IBM Plex Sans Condensed","IBM Plex Sans","PingFang TC","Microsoft JhengHei",sans-serif'; Chart.defaults.font.size = 12;
  const num = Chart.defaults.scales.linear.ticks.callback; Chart.defaults.scales.linear.ticks.callback = function(...a){ return minusOf(num.apply(this, a)); }; }
const endItems = (ch, final) => { const items = [];
  ch.data.datasets.forEach((d,i)=>{ if(!ch.isDatasetVisible(i)) return; const pts = ch.getDatasetMeta(i).data.filter(p=>!p.skip && Number.isFinite(p.y)); if(!pts.length) return;
    const e = pts[pts.length-1], p = final ? kfEl(e) : e; items.push({t:d.endLabel || d.label, c:d.borderColor, x:p.x, y:p.y, w:(d.borderWidth||1) > 2}); });
  items.sort((u,v)=>u.y-v.y);
  for(let k=1;k<items.length;k++) if(items[k].y - items[k-1].y < 14) items[k].y = items[k-1].y + 14;   // keep labels apart
  return items; };
// the room taken by those names, so that a figure is not written over them
const endBoxes = ch => endItems(ch, true).map(it=>{ const x = Math.min(it.x, ch.chartArea.right) + 8; return [x, it.y-8, ch.width, it.y+8]; });
const endLabels = {id:'endLabels', afterDatasetsDraw(ch){
  const {ctx, chartArea:a} = ch, items = endItems(ch);
  ctx.save(); ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
  items.forEach(it=>{ ctx.font = (it.w ? '600 ' : '') + '12px "IBM Plex Sans","PingFang TC","Microsoft JhengHei",sans-serif'; ctx.fillStyle = it.c; ctx.fillText(it.t, Math.min(it.x, a.right) + 8, it.y); });
  ctx.restore(); }};
// ---------- key figures on the charts (最高／最低／最新) ----------
// every chart shows at least its highest, lowest and latest figure; a figure is moved to a free spot (with a thin leader line when it
// ends up away from its point) instead of being written over another one. Positions are worked out once per chart update and cached
const KF_FONT = '"IBM Plex Sans Condensed","IBM Plex Sans","PingFang TC","Microsoft JhengHei",sans-serif';
const kfReset = {id:'kfReset', afterUpdate(ch){ ch.$kf = null; }};
const kfEl = el => el.getProps(['x','y','base','width'], true);   // final position, also while the chart is still animating
const kfNum = (v, dg, sign) => (sign ? (v>0?'+':v<0?'−':'') + Math.abs(v).toLocaleString('zh-TW',{minimumFractionDigits:dg,maximumFractionDigits:dg}) : v.toLocaleString('zh-TW',{minimumFractionDigits:dg,maximumFractionDigits:dg}));
const LAST_ROOM = 66;   // room at the right of a bar chart for the figure of the latest bar
const kfVal = v => v==null ? null : typeof v==='object' ? v.y : +v;
function kfGeom(ch){   // what a figure should not cover: points along the lines, and the bars
  const pts = [], rects = [];
  ch.data.datasets.forEach((d,k)=>{ if(!ch.isDatasetVisible(k)) return; const m = ch.getDatasetMeta(k); let q = null;
    m.data.forEach((el,i)=>{ const v = kfVal(d.data[i]); if(v==null || !Number.isFinite(v)) return; const p = kfEl(el);
      if(m.type==='bar'){ if(v) rects.push([p.x-p.width/2, Math.min(p.y,p.base), p.x+p.width/2, Math.max(p.y,p.base)]); return; }
      if(q){ const n = Math.min(60, Math.max(1, Math.ceil(Math.hypot(p.x-q.x, p.y-q.y)/5))); for(let j=1;j<=n;j++) pts.push([q.x+(p.x-q.x)*j/n, q.y+(p.y-q.y)*j/n]); } else pts.push([p.x,p.y]);
      q = p; }); });
  return {pts, rects};
}
// items: {x, y, l:prefix, v:figure, c:colour of the mark, up:preferred side, opt:leave out when there is no room right at the point}
function kfPlace(ch, items, boxes){
  const {ctx, chartArea:a} = ch, g = kfGeom(ch), out = [];
  items.forEach(q=>{ const H = q.tag ? 20 : 15;
    ctx.font = '11px '+KF_FONT; const wl = q.l ? ctx.measureText(q.l).width + 4 : 0; ctx.font = '600 12px '+KF_FONT; const w = wl + ctx.measureText(q.v).width + (q.tag ? 14 : 6);
    let best = null;
    for(const dist of q.opt ? [0] : [0,8,16,28,42,58,76,96]) for(const dx of [0,-w/2-8,w/2+8,-w,w]) for(const dir of dist===0 && Math.abs(dx)===w/2+8 ? [-1,1,0] : [-1,1]){   // dir 0 = beside the point
      const x0 = Math.min(Math.max(q.x + dx - w/2, a.left + 1), a.right + (q.over||0) - w), y0 = dir ? q.y + dir*(6 + dist) + (dir<0 ? -H : 0) : q.y - H/2, b = [x0, y0, x0+w, y0+H];
      if(b[1] < a.top - 3 || b[3] > a.bottom + 1 || boxes.some(o=>b[0] < o[2]+2 && b[2] > o[0]-2 && b[1] < o[3]+1 && b[3] > o[1]-1)) continue;
      let cost = dist*0.5 + Math.abs(dx)*0.12 + (dir===0 ? 2 : (dir<0) === !!q.up ? 0 : 9);
      if(ch.$avY!=null && b[1] < ch.$avY+2 && b[3] > ch.$avY-2) cost += 14;   // not across the average line
      for(const p of g.pts) if(p[0] > b[0]-1 && p[0] < b[2]+1 && p[1] > b[1]-1 && p[1] < b[3]+1) cost += 4;
      for(const o of g.rects){ const ox = Math.min(b[2],o[2]) - Math.max(b[0],o[0]), oy = Math.min(b[3],o[3]) - Math.max(b[1],o[1]); if(ox>0 && oy>0) cost += 40*ox*oy/(w*H); }
      if(!best || cost < best.cost) best = {cost, b, dir};
    }
    if(!best || (q.opt && best.cost > 14)) return;
    boxes.push(best.b); out.push(Object.assign({}, q, best, {wl}));
  });
  return out;
}
// a line colour as text or as the ground of a tag: moved towards the ink until it reads (4.5:1) on the card
const hexRgb = h => { h = h.trim().replace('#',''); if(h.length===3) h = [...h].map(x=>x+x).join(''); return /^[0-9a-f]{6}$/i.test(h) ? [0,2,4].map(i=>parseInt(h.slice(i,i+2),16)) : null; };
const lumOf = c => c.map(v=>{ v /= 255; return v<=.03928 ? v/12.92 : ((v+.055)/1.055)**2.4; }).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0);
const toneOf = c => { const a = hexRgb(String(c)), k = hexRgb(css('--card')), n = hexRgb(css('--ink')); if(!a || !k || !n) return c; const lk = lumOf(k); let m = a;
  for(let j=0;j<=10;j++){ m = a.map((v,i)=>Math.round(v + (n[i]-v)*j/10)); const l = lumOf(m); if((Math.max(l,lk)+.05)/(Math.min(l,lk)+.05) >= 4.5) break; } return `rgb(${m.join(',')})`; };
const kfDot = (ctx, q, card) => { ctx.beginPath(); ctx.arc(q.x, q.y, 3.6, 0, Math.PI*2); ctx.fillStyle = q.tag ? card : q.c; ctx.fill(); ctx.lineWidth = q.tag ? 2.2 : 1.5; ctx.strokeStyle = q.tag ? q.c : card; ctx.stroke(); };
function kfDraw(ch, out){
  const {ctx} = ch, card = css('--card'), ink = css('--ink'), mut = css('--muted');
  ctx.save(); ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.setLineDash([]);
  out.forEach(q=>{ if(q.side || !q.dir) { if(!q.side && q.c) kfDot(ctx, q, card); return; } const nx = Math.min(Math.max(q.x, q.b[0]), q.b[2]), ny = q.dir<0 ? q.b[3] : q.b[1];
    if(Math.hypot(nx-q.x, ny-q.y) > 13){ ctx.strokeStyle = q.tag ? q.c : mut; ctx.lineWidth = 1; ctx.globalAlpha = q.tag ? 1 : .65; ctx.beginPath(); ctx.moveTo(q.x, q.y); ctx.lineTo(nx, ny); ctx.stroke(); ctx.globalAlpha = 1; }
    if(q.c) kfDot(ctx, q, card); });
  out.forEach(q=>{ const y = (q.b[1]+q.b[3])/2;
    if(q.tag){ ctx.fillStyle = toneOf(q.c); ctx.beginPath(); ctx.roundRect(q.b[0], q.b[1], q.b[2]-q.b[0], 20, 3); ctx.fill(); ctx.fillStyle = card;
      ctx.font = '11px '+KF_FONT; ctx.fillText(q.l, q.b[0]+7, y+.5); ctx.font = '600 12px '+KF_FONT; ctx.fillText(q.v, q.b[0]+7+q.wl, y+.5); return; }
    if(q.side){ if(q.c){ ctx.fillStyle = q.c; ctx.fillRect(q.b[0], y-5, 3, 10); } }
    else { ctx.globalAlpha = .84; ctx.fillStyle = card; ctx.fillRect(q.b[0], q.b[1], q.b[2]-q.b[0], q.b[3]-q.b[1]); ctx.globalAlpha = 1; }
    let x = q.b[0] + (q.side && q.c ? 6 : 3);
    if(q.l){ ctx.font = '11px '+KF_FONT; ctx.fillStyle = mut; ctx.fillText(q.l, x, y+.5); x += q.wl; }
    if(q.v){ ctx.font = '600 12px '+KF_FONT; ctx.fillStyle = q.tc ? toneOf(q.tc) : ink; ctx.fillText(q.v, x, y+.5); } });
  ctx.restore();
}
const kfRun = (ch, name, build, boxes=[]) => { ch.$kf = ch.$kf || {}; if(!ch.$kf[name]) ch.$kf[name] = kfPlace(ch, build(), boxes); kfDraw(ch, ch.$kf[name]); return ch.$kf[name]; };
// highest / lowest / latest of a list of {v, x, y}: one item per point, the names joined when one point is several of them
function kfThree(P, mk, last=true, name=''){
  if(!P.length) return []; let hi = P[0], lo = P[0]; P.forEach(p=>{ if(p.v > hi.v) hi = p; if(p.v <= lo.v) lo = p; });
  const L = P[P.length-1], one = hi.v === lo.v, m = new Map(), add = (p,t) => m.set(p, (m.get(p)||[]).concat(t));
  if(last) add(L,'最新'); if(!one){ add(hi,'最高'); add(lo,'最低'); }
  return [...m].map(([p,t])=>mk(p, name + t.join('・'), p!==lo || one));
}
// line charts. Several lines: only their names at the right end; the figures are in the table beside the chart (quoteTable), and the
// line picked there gets its highest and lowest as tags in its own colour. One line: the tags are always on it, the latest figure at its end
const kfLines = o => ({id:'kfLines', afterDatasetsDraw(ch){
  const a = ch.chartArea, {ctx} = ch; ch.$kf = ch.$kf || {};
  const pts = k => { const d = ch.data.datasets[k], M = ch.getDatasetMeta(k).data, dg = d.yAxisID==='y2' ? o.d2 : o.d;
    return d.data.map((x,i)=>({v:kfVal(x), i})).filter(p=>p.v!=null && Number.isFinite(p.v)).map(p=>{ const e = kfEl(M[p.i]); return {v:p.v, i:p.i, x:e.x, y:e.y, c:d.borderColor, dg}; }); };
  const mk = (p,l,up) => ({x:p.x, y:p.y, l, v:kfNum(p.v, p.dg, o.sign), c:p.c, up, tag:true});
  if(!ch.$kf.lines){
    const L = ch.data.datasets.map((d,k)=>{ if(!ch.isDatasetVisible(k) || ch.getDatasetMeta(k).type!=='line') return null; const P = pts(k); return P.length ? {P, k, d, n:o.name(d)} : null; }).filter(Boolean);
    const side = []; let items = [];
    if(o.side){
      const S = L.map(x=>{ const p = x.P[x.P.length-1]; return Object.assign({}, p, {k:x.k, n:x.n}); }).sort((u,v)=>u.y-v.y), gap = Math.min(15, Math.max(11, (a.bottom-a.top)/Math.max(1,S.length)));
      S.forEach((p,i)=>{ if(i && p.y - S[i-1].y < gap) p.y = S[i-1].y + gap; });
      const over = S.length ? S[S.length-1].y - (a.bottom-4) : 0; if(over>0) for(let i=S.length-1, lim=a.bottom-4; i>=0 && S[i].y > lim; i--, lim-=gap) S[i].y = lim;
      S.forEach(p=>side.push({side:1, k:p.k, l:'', v:o.multi ? p.n : kfNum(p.v, p.dg, o.sign), tc:p.c, b:[a.right+4, p.y-7, ch.width, p.y+7], wl:0}));
      if(!o.multi && S.length){ const y = S[0].y - 15 >= a.top - 4 ? S[0].y - 15 : S[0].y + 15; side.push({side:1, l:'最新', v:'', b:[a.right+4, y-7, ch.width, y+7], wl:0}); }
    }
    if(o.one) L.forEach(x=>items.push(Object.assign(mk(x.P[0], x.n, true), {tag:false})));   // a single date: line name and figure beside each point
    else if(o.pool) items = kfThree(L.slice().reverse().flatMap(x=>x.P).sort((u,v)=>u.i-v.i), mk);   // yields next to an amount: one highest, lowest and latest in all (等殖 first on the same day)
    else if(!o.multi && !o.plain) L.forEach(x=>items.push(...kfThree(x.P, mk, !o.side)));
    ch.$kf.side = side; ch.$kf.lines = kfPlace(ch, items, []);
  }
  const hl = o.multi ? ch.$hl : null;
  ch.$kf.side.forEach(q=>{ ctx.save(); if(hl!=null && q.k!==hl) ctx.globalAlpha = .3; kfDrawSide(ch, q); ctx.restore(); });
  kfDraw(ch, ch.$kf.lines);
  if(hl!=null && !o.plain && ch.isDatasetVisible(hl)) kfRun(ch, 'h'+hl, ()=>kfThree(pts(hl), mk, false)); }});
const kfDrawSide = (ch, q) => { const {ctx} = ch; ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.font = (q.v ? '600 12px ' : '11px ')+KF_FONT; ctx.fillStyle = q.v ? toneOf(q.tc) : css('--muted'); ctx.fillText(q.v || q.l, q.b[0]+3, (q.b[1]+q.b[3])/2+.5); };
// ---------- the table beside a chart with several lines ----------
// first call: the chart box moves into a wrapper with room for the table; with one line (or one date) the table is hidden
function quoteBox(id, rows){
  const box = $(id).closest('.chartbox'); let g = box.closest('.qgrid');
  if(!g){ if(!rows) return null; const w = document.createElement('div'); w.className = 'qwrap'; w.innerHTML = '<div class="qgrid"><div class="qtab"></div></div>'; box.before(w); g = w.firstChild; g.prepend(box); }
  const tab = g.querySelector('.qtab'); g.classList.toggle('multi', rows>0); tab.hidden = !rows; tab.classList.toggle('many', rows>7); if(!rows) tab.innerHTML = '';
  g.style.setProperty('--qh', Math.min(560, Math.max(300, rows>7 ? 30 + rows*27 : 40 + rows*42)) + 'px');
  return tab;
}
function quoteTable(ch, tab, o){
  const lab = ch.data.labels || [], nLab = lab.length, R = ch.data.datasets.map((d,k)=>{
    const P = d.data.map((x,i)=>({v:kfVal(x), i, d:lab[i] || (x && (x.d || (x.r && x.r.d))) || ''})).filter(p=>p.v!=null && Number.isFinite(p.v)); if(!P.length) return null;
    let hi = P[0], lo = P[0]; P.forEach(p=>{ if(p.v > hi.v) hi = p; if(p.v <= lo.v) lo = p; });
    const now = P[P.length-1], bp = d.yAxisID==='y2' || o.d<3, dg = d.yAxisID==='y2' ? o.d2 : o.d;
    return {d, k, now, hi, lo, bp, y2:d.yAxisID==='y2', chg:P.length>1 ? (now.v-P[0].v)*(bp || (o.unit && o.unit!=='%') ? 1 : 100) : null, from:P[0], f:v=>kfNum(v, dg, o.sign), late:nLab ? now.i < nLab-1 : true}; }).filter(Boolean);
  R.sort((u,v)=>u.y2-v.y2 || v.now.v-u.now.v);   // same order as the line ends on the chart
  const mix = new Set(R.map(r=>r.bp)).size > 1, unit = r => o.unit || (r.bp ? 'bp' : '%'), rate = !o.unit || o.unit==='%';
  tab.innerHTML = `<table><thead><tr><th>${o.head}</th><th>最新${mix || !R.length ? '' : ' '+unit(R[0])}</th><th>區間漲跌 ${rate ? 'bp' : o.unit}</th><th>最低 － 最高</th></tr></thead><tbody>` + R.map(r=>{
    const at = r.hi.v===r.lo.v ? 50 : (r.now.v-r.lo.v)/(r.hi.v-r.lo.v)*100, dash = (r.d.borderDash||[]), st = !dash.length ? 'solid' : dash[0] < 1 ? 'dotted' : 'dashed';
    return `<tr tabindex="0" data-k="${r.k}"><td title="${esc(r.d.label)}"><span class="qk" style="border-top-style:${st};border-top-color:${r.d.borderColor}"></span>${esc(o.full(r.d))}</td>`
      + `<td title="${esc(r.now.d)}">${r.late && R.length>7 ? `<span class="qd">${esc(String(r.now.d).slice(5).replace('-','/'))}</span>` : ''}<span class="qn">${r.f(r.now.v)}</span>${mix ? ' <span class="ql">'+unit(r)+'</span>' : ''}${r.late && R.length<=7 ? `<span class="qd">${esc(String(r.now.d))}</span>` : ''}</td>`
      + `<td title="${esc(r.from.d)} 至 ${esc(r.now.d)}">${fChg(r.chg, rate ? 1 : o.d)}</td>`
      + `<td class="ql" title="最低 ${r.f(r.lo.v)}（${esc(r.lo.d)}）、最高 ${r.f(r.hi.v)}（${esc(r.hi.d)}）">${r.f(r.lo.v)}<span class="qb"><i style="left:${at.toFixed(1)}%;background:${r.d.borderColor}"></i></span>${r.f(r.hi.v)}</td></tr>`; }).join('') + '</tbody></table>';
  // pointing at a row (or its keyboard focus) lifts its line on the chart; a click or Enter keeps it until the next one
  let pin = null; const rows = [...tab.querySelectorAll('tbody tr')], show = k => { ch.$hl = k; rows.forEach(r=>r.classList.toggle('on', +r.dataset.k===k)); if(ch.ctx) ch.draw(); };
  rows.forEach(r=>{ const k = +r.dataset.k, flip = () => { pin = pin===k ? null : k; show(pin); };
    if(matchMedia('(hover: hover)').matches){ r.onmouseenter = ()=>show(k); r.onmouseleave = ()=>show(pin); }
    r.onclick = flip; r.onkeydown = e=>{ if(e.key==='Enter' || e.key===' '){ e.preventDefault(); flip(); } }; });
}
// yield curves: the figure at each tenor of the current curve, both ends first
const kfCurve = o => ({id:'kfCurve', afterDatasetsDraw(ch){ kfRun(ch, 'curve', ()=>ch.data.datasets.flatMap((d,k)=>{ if(!o.main(d,k) || !ch.isDatasetVisible(k)) return [];
  const M = ch.getDatasetMeta(k).data, P = d.data.map((x,i)=>({v:kfVal(x), i})).filter(p=>p.v!=null).map(p=>{ const e = kfEl(M[p.i]); return {v:p.v, x:e.x, y:e.y}; }); if(!P.length) return [];
  const vs = P.map(p=>p.v), hi = Math.max(...vs), lo = Math.min(...vs), rank = p => p.v===hi || p.v===lo ? 0 : 1;
  return P.sort((u,v)=>rank(u)-rank(v)).map(p=>({x:p.x, y:p.y, l:'', v:kfNum(p.v, o.d==null ? 4 : o.d), tc:d.borderColor, up:k===0, opt:rank(p)>0, over:4})); }), optOf(ch.canvas.id).ends ? endBoxes(ch) : []); }});
// focus bars: the latest period (maturity charts: the largest year) keeps its full colour and the others step back; while the pointer
// is on a period, that one takes the focus. Charts by category (c1np) have no latest period and stay in full colour
const focusOf = ch => { const id = ch.canvas.id, n = (ch.data.labels||[]).length; if(optOf(id).focus==='none' || n < 2) return -1;
  const vis = ch.data.datasets.map((d,k)=>k).filter(k=>(ch.data.datasets[k].type || ch.config.type)==='bar' && ch.isDatasetVisible(k)); if(!vis.length) return -1;
  const tot = ch.data.labels.map((_,i)=>vis.reduce((s,k)=>s+Math.abs(+ch.data.datasets[k].data[i]||0),0));
  if(optOf(id).focus==='max') return tot.indexOf(Math.max(...tot));
  for(let i=n-1;i>=0;i--) if(tot[i]) return i; return -1; };
// average of the complete periods, as a dashed line: years marked with months (2026（1–11月）) and the first and last month of a monthly
// range may be incomplete and are left out
const avgOf = (ch, tots) => { const lab = ch.data.labels.map(l=>[].concat(l).join('')); let ix = lab.map((_,i)=>i), name = '平均';
  if(/^\d{4}([（(]|$)/.test(lab[0])){ ix = ix.filter(i=>!/月/.test(lab[i])); name = '完整年度平均'; }
  else if(/^\d{4}[-\/]\d{2}$/.test(lab[0])){ ix = ix.slice(1,-1); name = '完整月份平均'; }
  else if(ix.some(i=>!tots[i])){ ix = ix.filter(i=>tots[i]); name = '有資料日平均'; }   // days without any amount (or not disclosed yet) do not pull it down
  return ix.length < 3 ? null : {v:ix.reduce((s,i)=>s+tots[i],0)/ix.length, name}; };
const barFinish = {id:'barFinish',
  afterDatasetDraw(ch, {index:k, meta}){
    if(meta.type!=='bar') return; const {ctx, chartArea:a} = ch, hz = ch.options.indexAxis==='y', act = ch.getActiveElements(), ghost = ch.data.datasets[k]._ghost;
    const on = act.length ? act[0].index : ghost ? -1 : focusOf(ch); if(on < 0) return;
    ctx.save(); ctx.beginPath(); ctx.rect(a.left, a.top-1, a.right-a.left, a.bottom-a.top+2); ctx.clip(); ctx.fillStyle = css('--card'); ctx.globalAlpha = .55;
    meta.data.forEach((el,i)=>{ if(i===on) return; const p = el.getProps(['x','y','base','width','height']);
      if(hz) ctx.fillRect(Math.min(p.x,p.base), p.y-p.height/2, Math.abs(p.x-p.base), p.height); else ctx.fillRect(p.x-p.width/2, Math.min(p.y,p.base), p.width, Math.abs(p.base-p.y)); });
    ctx.restore(); },
  afterDatasetsDraw(ch){
    const k = ch.data.datasets.findIndex((d,i)=>ch.isDatasetVisible(i) && ch.getDatasetMeta(i).type==='bar'); if(k<0) return;
    const {ctx, chartArea:a} = ch, hz = ch.options.indexAxis==='y', z = Math.round(ch.getDatasetMeta(k).vScale.getPixelForValue(0)) + .5; if(hz ? z < a.left-1 || z > a.right+1 : z < a.top-1 || z > a.bottom+1) return;
    ctx.save(); ctx.strokeStyle = css('--muted'); ctx.globalAlpha = .75; ctx.lineWidth = 1; ctx.beginPath(); if(hz){ ctx.moveTo(z,a.top); ctx.lineTo(z,a.bottom); } else { ctx.moveTo(a.left,z); ctx.lineTo(a.right,z); } ctx.stroke(); ctx.restore(); }};
// line finish: smooth thin lines without a dot on every date; the latest point is a ringed dot, the date under the pointer gets a
// vertical guide, and pointing at a name in the legend lets the other lines step back
const lineFinish = {id:'lineFinish',
  beforeDatasetsDraw(ch){ const act = ch.getActiveElements(); if(!act.length) return; const {ctx, chartArea:a} = ch, x = Math.round(act[0].element.x) + .5; if(x < a.left || x > a.right+1) return;
    ctx.save(); ctx.strokeStyle = css('--muted'); ctx.globalAlpha = .6; ctx.lineWidth = 1; ctx.setLineDash([3,3]); ctx.beginPath(); ctx.moveTo(x, a.top); ctx.lineTo(x, a.bottom); ctx.stroke(); ctx.restore(); },
  beforeDatasetDraw(ch, {index, meta}){ const {ctx, chartArea:a} = ch; ctx.save(); if(ch.$hl==null) return; if(ch.$hl!==index){ ctx.globalAlpha = .16; return; }
    const el = meta.dataset; if(meta.type!=='line' || !el || !el.options) return;
    // the picked line: thicker, with a light wash of its colour below it
    const d = ch.data.datasets[index], rgb = hexRgb(String(d.borderColor)), P = meta.data.filter(p=>!p.skip && Number.isFinite(p.y)), up = d.stepped==='after';   // 'after': the value holds until the next point
    if(rgb && P.length > 1){ const g = ctx.createLinearGradient(0,a.top,0,a.bottom); g.addColorStop(0,`rgba(${rgb},.22)`); g.addColorStop(1,`rgba(${rgb},0)`);
      ctx.save(); ctx.beginPath(); ctx.rect(a.left,a.top,a.right-a.left,a.bottom-a.top); ctx.clip(); ctx.beginPath(); ctx.moveTo(P[0].x, a.bottom);
      P.forEach((p,i)=>{ if(up && i) ctx.lineTo(P[i-1].x, p.y); ctx.lineTo(p.x, p.y); }); ctx.lineTo(P[P.length-1].x, a.bottom); ctx.closePath(); ctx.fillStyle = g; ctx.fill(); ctx.restore(); }
    el.$o = el.options; el.options = Object.create(el.$o, {borderWidth:{value:(+d.borderWidth||2) + 1.2}}); },
  afterDatasetDraw(ch, {meta}){ const el = meta.dataset; if(el && el.$o){ el.options = el.$o; el.$o = null; } ch.ctx.restore(); }};
function finishLines(id, cfg){
  const all = cfg.data.datasets, isLine = d => (d.type || cfg.type)==='line', L = all.filter(d=>isLine(d) && d.showLine!==false), mixed = all.some(d=>!isLine(d)), curve = optOf(id).ends, card = css('--card');
  if(!all.some(isLine)) return;
  L.forEach(d=>{ const main = !(d.borderDash||[]).length, V = d.data.map(kfVal), ok = i => V[i]!=null && Number.isFinite(V[i]), n = V.filter((_,i)=>ok(i)).length; let last = V.length-1; while(last > 0 && !ok(last)) last--;
    if(d.pointStyle==='line') d.pointStyle = 'circle';
    d.borderJoinStyle = 'round'; d.pointHoverRadius = 5; d.pointHoverBorderWidth = 2; d.pointHoverBorderColor = card;
    if(main) d.borderWidth = curve ? 2.4 : 2;
    if(curve){ if(main){ d.pointRadius = 3.5; d.pointBackgroundColor = card; d.pointBorderColor = d.borderColor; d.pointBorderWidth = 2; d.pointHoverBackgroundColor = d.borderColor; } return; }
    d.pointBorderWidth = 1.5; if(!Array.isArray(d.pointBorderColor)) d.pointBorderColor = card; if(d.pointBackgroundColor==null) d.pointBackgroundColor = d.borderColor;
    if(optOf(id).dots){ if(d.pointRadius==null) d.pointRadius = 3; return; }
    // traded on few of the dates: every trade is a dot, and the stretch without trades is only a faint dotted link
    const span = V.length > 5 && d.spanGaps && n > 1 && n < V.length*.6 && !d.stepped, sparse = span && main;
    if(span){ const pale = hexRgb(String(d.borderColor)); d.segment = {borderDash:c=>c.p0.skip || c.p1.skip ? [2,4] : undefined, borderColor:c=>(c.p0.skip || c.p1.skip) && pale ? `rgba(${pale},.45)` : undefined}; }
    d.pointRadius = c => { const i = c.dataIndex; return i===last ? 4.5 : n <= 3 || (sparse && ok(i)) || (!d.spanGaps && ok(i) && !ok(i-1) && !ok(i+1)) ? 3 : 0; }; });
  // a single line on its own: a light wash below it
  if(L.length===1 && all.length===1 && !curve){ const d = L[0], hex = d.borderColor, rgb = /^#[0-9a-f]{6}$/i.test(hex) && [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)).join(',');
    if(rgb){ d.fill = 'start'; d.backgroundColor = c => { const a = c.chart.chartArea; if(!a) return hex; const g = c.chart.ctx.createLinearGradient(0,a.top,0,a.bottom); g.addColorStop(0,`rgba(${rgb},.2)`); g.addColorStop(1,`rgba(${rgb},0)`); return g; }; } }
  // the zero level of a spread is drawn stronger
  Object.entries(cfg.options.scales||{}).forEach(([k,s])=>{ if(k!=='x' && s.grid && s.grid.display!==false) s.grid.color = c => c.tick && c.tick.value===0 && c.scale.min < 0 ? css('--muted') : css('--line'); });
  const lg = cfg.options.plugins.legend = Object.assign({}, cfg.options.plugins.legend||{}), lab = lg.labels = Object.assign({}, lg.labels||{});
  if(matchMedia('(hover: hover)').matches) lg.onHover = (e, it, l)=>{ if(l.chart.$hl!==it.datasetIndex){ l.chart.$hl = it.datasetIndex; l.chart.draw(); } }; lg.onLeave = (e, it, l)=>{ l.chart.$hl = null; l.chart.draw(); };
  if(!lab.generateLabels){   // a short stroke (dashed when the line is) instead of a square
    lab.usePointStyle = true; if(!mixed && L.length===all.length) lab.pointStyleWidth = 22;
    lab.generateLabels = c => Chart.defaults.plugins.legend.labels.generateLabels(c).map(l=>{ const d = c.data.datasets[l.datasetIndex]; if(!isLine(d)) return l;
      if(d.showLine===false){ l.pointStyle = d.pointStyle || 'circle'; l.rotation = d.rotation; return l; }
      return Object.assign(l, {pointStyle:'line', strokeStyle:d.borderColor, lineWidth:2.5, lineDash:(d.borderDash||[]).length ? [4,3] : []}); }); }
  cfg.plugins.push(lineFinish);
}
// opt: what kind of figures the chart shows; see references/charts.md
function chart(id, cfg, opt){
  OPT[id] = opt || {};
  if(cfg.data.labels){ const o = cfg.options = cfg.options || {}, s = o.scales = o.scales || {}; ['x','y'].forEach(k=>{ s[k] = s[k] || {}; s[k].ticks = Object.assign({color:css('--muted')}, k==='x' ? {maxRotation:0, autoSkipPadding:16} : {}, s[k].ticks||{}); }); }   // dates lie flat and thin out
  if(!window.Chart) return;
  if(charts[id]) charts[id].destroy();
  const ink = css('--muted'), line = css('--line');
  cfg.options = Object.assign({responsive:true, maintainAspectRatio:false, interaction:{mode:'index',intersect:false},
    plugins:{legend:{labels:{color:ink,boxWidth:12}}, tooltip:{}},
    scales:{x:{ticks:{color:ink,maxRotation:0,autoSkipPadding:16},grid:{color:line}}, y:{ticks:{color:ink},grid:{color:line}}}}, cfg.options||{});
  // quieter axes: no vertical grid lines, light horizontal ones, no axis borders
  Object.entries(cfg.options.scales||{}).forEach(([k,s])=>{
    s.border = {display:false, dash:[2,4]};   // dotted guide lines
    if(k==='x' && !(cfg.data.datasets||[]).some(d=>d.type==='line' && cfg.data.labels===undefined)) s.grid = {display:false};
    else if(k!=='x') s.grid = Object.assign({color:line, drawTicks:false}, s.grid && s.grid.display===false ? {display:false} : {});
    s.ticks = Object.assign({padding:6}, s.ticks||{});
  });
  cfg.options.plugins = Object.assign({}, cfg.options.plugins||{});
  { const lg = cfg.options.plugins.legend = Object.assign({}, cfg.options.plugins.legend||{}); lg.labels = Object.assign({color:ink, boxWidth:12}, lg.labels||{}); }
  cfg.options.plugins.tooltip = Object.assign({backgroundColor:css('--card'), titleColor:css('--ink'), bodyColor:css('--ink'), footerColor:css('--muted'),
    borderColor:css('--line-strong'), borderWidth:1, padding:10, cornerRadius:6, boxPadding:4, usePointStyle:true}, cfg.options.plugins.tooltip||{});
  // yield curves: name each line at its right end instead of a legend
  if(optOf(id).ends){
    cfg.options.plugins.legend = Object.assign({}, cfg.options.plugins.legend||{}, {display:false});
    cfg.options.layout = Object.assign({}, cfg.options.layout||{}, {padding:{right:92, top:8}});
    cfg.plugins = (cfg.plugins||[]).concat([endLabels]);
  }
  const hasBar = (cfg.data.datasets||[]).some(d=>(d.type || cfg.type)==='bar');
  cfg.plugins = (hasBar ? [barFinish] : []).concat(cfg.plugins||[], [kfReset]);   // barFinish first: figures go on top of it
  if(hasBar){
    // bars behind a yield line stay pale; only the latest one is darker
    cfg.data.datasets.forEach(d=>{ if(d.backgroundColor===css('--bar-ghost')){ const g = d.backgroundColor, s = css('--bar-soft'); d._ghost = true; d.backgroundColor = c => c.dataIndex!=null && c.dataIndex===focusOf(c.chart) ? s : g; } });
    // the date in focus is written in ink on the axis
    const xs = (cfg.options.scales||{}).x; if(xs && cfg.options.indexAxis!=='y') xs.ticks = Object.assign({}, xs.ticks, {color:c=>c.tick && c.tick.value===focusOf(c.chart) ? css('--ink') : ink, font:c=>c.tick && c.tick.value===focusOf(c.chart) ? {weight:'600'} : {}});
  }
  if(hasBar) Object.entries(cfg.options.scales||{}).forEach(([k,s])=>{ if(k!=='x' && s.ticks && s.ticks.stepSize==null && s.ticks.maxTicksLimit==null) s.ticks.maxTicksLimit = 7; });
  finishLines(id, cfg);
  const kf = optOf(id).lines ? Object.assign({d:2, name:d=>d.label, head:'項目'}, optOf(id).lines) : null; let quote = null;
  if(kf){
    const sc = cfg.options.scales || {}, nL = cfg.data.datasets.filter(d=>(d.type || cfg.type)==='line' && d.data.some(x=>Number.isFinite(kfVal(x)) && kfVal(x)!=null)).length;
    kf.full = kf.full || kf.name; kf.one = (cfg.data.labels||[]).length === 1; kf.multi = !kf.pool && !kf.one && nL > 1;
    kf.side = !kf.one && !(kf.plain && !kf.multi) && !Object.entries(sc).some(([k,s])=>k!=='x' && s.position==='right' && s.display!==false);
    if(!kf.pool) quote = quoteBox(id, kf.multi ? nL : 0);
    Object.entries(sc).forEach(([k,s])=>{ if(k!=='x') s.grace = '20%'; });   // room above and below the lines
    if(kf.side){ const g = $(id).getContext('2d'); g.save(); g.font = '600 12px '+KF_FONT; const w = kf.multi ? Math.max(...cfg.data.datasets.map(d=>g.measureText(kf.name(d)).width)) + 12 : kf.d>=3 ? 50 : 46; g.restore();
      cfg.options.layout = Object.assign({}, cfg.options.layout||{}, {padding:Object.assign({}, (cfg.options.layout||{}).padding || {}, {right:Math.ceil(w)})});
      if(kf.multi) cfg.options.plugins.legend = Object.assign({}, cfg.options.plugins.legend||{}, {display:false}); }   // names are at the line ends and in the table
    cfg.plugins.push(kfLines(kf));
  }
  if(optOf(id).curve) cfg.plugins.push(kfCurve({main:(d,k)=>k===0, d:optOf(id).curve.d}));
  // 1 to 3 dates in a volume chart: one horizontal bar per date instead of a few fat columns
  const box = $(id) && $(id).parentElement;
  const horiz = optOf(id).short && (cfg.data.labels||[]).length > 0 && cfg.data.labels.length <= 3;
  if(box && optOf(id).short){ if(!('h' in box.dataset)) box.dataset.h = box.style.height || ''; box.style.height = horiz ? (72 + 40*cfg.data.labels.length) + 'px' : box.dataset.h; }
  if(horiz){
    const sc = cfg.options.scales || {}, x = sc.x || {}, y = sc.y || {};
    cfg.options.indexAxis = 'y';
    cfg.options.scales = {x:Object.assign({}, y, {grid:{color:css('--line'), drawTicks:false}}), y:Object.assign({}, x, {grid:{display:false}})};
    cfg.options.layout = Object.assign({}, cfg.options.layout||{}, {padding:{top:4, right:56}});
  }
  else if(optOf(id).short && (cfg.data.labels||[]).length > 12) cfg.options.layout = Object.assign({}, cfg.options.layout||{}, {padding:{right:LAST_ROOM}});   // the latest figure stands beside its bar
  // one label per day: month/day on the axis, the year under the first date and where it changes (worked out after dates are left out for room)
  if(!horiz && optOf(id).dates!=='full' && cfg.options.scales && cfg.options.scales.x){ const xs = cfg.options.scales.x, L = cfg.data.labels||[], day = /^\d{4}-\d\d-\d\d$/, md = l => l.slice(5).replace('-','/');
    if(L.length && L.every(l=>day.test(l))){
      xs.ticks = Object.assign({}, xs.ticks, {callback:(v,i)=>i ? md(L[v]) : [md(L[v]), L[v].slice(0,4)]});
      xs.afterUpdate = sc => sc.ticks.forEach((t,i)=>{ const l = L[t.value], q = i ? L[sc.ticks[i-1].value] : ''; if(l) t.label = q.slice(0,4)===l.slice(0,4) ? md(l) : [md(l), l.slice(0,4)]; }); } }
  cfg.options.plugins.legend = Object.assign({position:'top', align:'end'}, cfg.options.plugins.legend||{});
  cfg.options.plugins.legend.labels = Object.assign({usePointStyle:true, pointStyle:'rectRounded', boxWidth:10, boxHeight:10}, cfg.options.plugins.legend.labels||{});
  // only one to three dates (e.g. a single-day range): keep bars slim instead of filling the whole chart width
  const nLab = (cfg.data.labels || []).length;
  if(nLab && nLab <= 3) (cfg.data.datasets||[]).forEach(d=>{ if((d.type || cfg.type)==='bar' && d.maxBarThickness==null) d.maxBarThickness = 30; });
  // bar marks: a 2px gap in the page colour between stacked segments (and around every bar), rounded 3px corners only on the outer end of each stack
  const gap = css('--card');
  const outerEnd = c => {
    const ds = c.chart.data.datasets, me = ds[c.datasetIndex], v = +c.raw || 0;
    if(!v) return 0; if(me.stack == null) return 3;
    for(let k = c.datasetIndex + 1; k < ds.length; k++){
      const o = ds[k];
      if((o.type || cfg.type) !== 'bar' || o.stack !== me.stack || !c.chart.isDatasetVisible(k)) continue;
      const w = +o.data[c.dataIndex] || 0; if(w && Math.sign(w) === Math.sign(v)) return 0;
    }
    return 3;
  };
  (cfg.data.datasets||[]).forEach(d=>{
    if((d.type || cfg.type) !== 'bar') return;
    if(d.borderColor == null) d.borderColor = gap;
    if(d.hoverBackgroundColor == null) d.hoverBackgroundColor = d.backgroundColor;   // keep the legend's colour under the pointer
    if(d.maxBarThickness == null && d.barThickness == null) d.maxBarThickness = 44;   // slim columns also when there are only a few
    if(d.borderWidth == null) d.borderWidth = d.stack ? (horiz ? {right:1.5} : {top:1.5}) : 0;
    if(d.borderRadius == null) d.borderRadius = c => { const r = outerEnd(c); return r ? (horiz ? {topRight:r, bottomRight:r, topLeft:0, bottomLeft:0} : {topLeft:r, topRight:r, bottomLeft:0, bottomRight:0}) : 0; };
    if(d.borderSkipped == null) d.borderSkipped = 'start';
  });
  charts[id] = new Chart($(id), cfg);
  if(kf && kf.multi) quoteTable(charts[id], quote, kf);
}

const legendGap = {id:'legendGap', beforeInit(ch){ const lg = ch.legend; if(!lg || lg._gapPatched) return; const fit = lg.fit; lg.fit = function(){ fit.call(this); this.height += 20; }; lg._gapPatched = true; }};
// writes the stack total (億元, integer) above each bar; follows the legend when a type is hidden
const stackTotals = {id:'stackTotals', afterDatasetsDraw(ch){
  const {ctx} = ch, n = ch.data.labels.length, vis = ch.data.datasets.map((d,i)=>i).filter(i=>ch.isDatasetVisible(i));
  if(!vis.length) return;
  // options.plugins.stackTotals.digits: decimals shown (default 0; 'auto' = 2 / 1 / 0 by size). When there is no room for
  // every bar's total, only the latest, highest and lowest are written (noLast: maturity charts, whose last year is not "latest")
  const opt = (ch.options.plugins && ch.options.plugins.stackTotals) || {};
  const tots = ch.data.labels.map((_,i)=>vis.reduce((s,k)=>s+(+ch.data.datasets[k].data[i]||0),0));
  const mx = Math.max(0, ...tots);
  const dg = opt.digits==='auto' ? (mx < 100 ? 2 : mx < 1000 ? 1 : 0) : (opt.digits || 0);
  const idx = tots.map((t,i)=>i).filter(i=>tots[i]), fmt = v => v.toLocaleString('zh-TW',{minimumFractionDigits:dg,maximumFractionDigits:dg});
  ctx.save(); ctx.font = '600 12px "IBM Plex Sans Condensed","IBM Plex Sans","Microsoft JhengHei",sans-serif'; ctx.fillStyle = css('--ink');
  if(ch.options.indexAxis === 'y'){ ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    idx.forEach(i=>ctx.fillText(fmt(tots[i]), Math.max(...vis.map(k=>ch.getDatasetMeta(k).data[i].x)) + 6, ch.getDatasetMeta(vis[0]).data[i].y)); ctx.restore(); return; }
  const foc = focusOf(ch), fnt = f => (f ? '600 14px ' : '12px ') + '"IBM Plex Sans Condensed","IBM Plex Sans","Microsoft JhengHei",sans-serif';
  const av = opt.noLast || optOf(ch.canvas.id).focus==='max' ? null : avgOf(ch, tots);
  ch.$avY = av ? ch.getDatasetMeta(vis[0]).vScale.getPixelForValue(av.v) : null;
  if(av){ const a = ch.chartArea, y = ch.getDatasetMeta(vis[0]).vScale.getPixelForValue(av.v), hb = ((ch.legend||{}).legendHitBoxes||[]), s = `${av.name} ${fmt(av.v)}`;
    ctx.save(); ctx.strokeStyle = ctx.fillStyle = css('--muted'); ctx.lineWidth = 1.25; ctx.setLineDash([6,4]); ctx.beginPath(); ctx.moveTo(a.left, y); ctx.lineTo(a.right, y); ctx.stroke();
    ctx.font = '12px '+KF_FONT; ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; const w = ctx.measureText(s).width + 26, top = hb.length ? hb[0].top + hb[0].height/2 : 8;
    // named at the top left, on the legend's row; under a legend that fills the row, just below it
    const ly = !hb.length || Math.min(...hb.map(h=>h.left)) > a.left + w + 8 ? top : Math.max(...hb.map(h=>h.top + h.height)) + 9;
    ctx.beginPath(); ctx.moveTo(a.left, ly); ctx.lineTo(a.left+20, ly); ctx.stroke(); ctx.setLineDash([]); ctx.fillText(s, a.left+26, ly); ctx.restore(); }
  const P = idx.map(i=>({v:tots[i], x:kfEl(ch.getDatasetMeta(vis[0]).data[i]).x, y:Math.min(...vis.map(k=>kfEl(ch.getDatasetMeta(k).data[i]).y)), i, w:ctx.measureText(fmt(tots[i])).width*(i===foc ? 1.25 : 1)}));
  if(P.every((p,k)=>!k || p.x - P[k-1].x >= (p.w + P[k-1].w)/2 + 5)){ ctx.textAlign = 'center'; ctx.textBaseline = 'bottom'; const ay = av ? ch.getDatasetMeta(vis[0]).vScale.getPixelForValue(av.v) : null; P.forEach(p=>{ const f = p.i===foc || foc<0; ctx.font = fnt(f); const by = ay!=null && ay > p.y-20 && ay < p.y-2 ? ay-3 : p.y-4;   // a total that would sit on the average line goes just above it
    ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.strokeStyle = css('--card'); ctx.strokeText(fmt(p.v), p.x, by); ctx.fillStyle = css(f ? '--ink' : '--muted'); ctx.fillText(fmt(p.v), p.x, by); }); }
  else kfRun(ch, 'tot', ()=>kfThree(P, (p,l)=>({x:p.x, y:p.y, l, v:fmt(p.v), c:css('--ink'), up:true, over:l.startsWith('最新') && optOf(ch.canvas.id).short ? LAST_ROOM : 0}), !opt.noLast));
  ctx.restore(); }};
// ---------- lookup ----------
const normQ = s => String(s||'').normalize('NFKC').replace(/臺/g,'台').replace(/\s/g,'').toUpperCase();   // 臺/台, full-width letters and spaces are the same
// items meant by a query, out of L ({name, id, alias:[...]}): exact id, exact name, part of a name, then letters in order (中信金)
function findItems(q, L){
  const n = normQ(q); if(!n) return []; const A = x => [x.name, ...(x.alias||[])].map(normQ);
  let H = L.filter(x=>normQ(x.id)===n); if(H.length) return H;
  H = L.filter(x=>A(x).includes(n)); if(H.length) return H;
  const stem = n.replace(/股份有限公司|有限公司|公司/g,'') || n;
  H = L.filter(x=>normQ(x.id).includes(n) || A(x).some(a=>a.includes(stem))); if(H.length || n.length < 3) return H;
  return L.filter(x=>{ const m = normQ(x.name); if(m[0]!==n[0]) return false; let k = 0; for(const ch of m) if(ch===n[k]) k++; return k===n.length; });
}
// after a choice the clicked button is gone: keyboard users go on from the result's name
const landOn = el => { if(document.activeElement && document.activeElement!==document.body) return; const h = el && el.querySelector('.bhead, h3'); if(h){ h.tabIndex = -1; h.focus({preventScroll:true}); } };
// a search box with its button: Enter or the button asks; none -> a message, several -> choices, one -> show(item)
function lookup(o){   // {input, button, out, items(), show(item, out), what:'銀行', example}
  const box = $(o.input), out = $(o.out);
  const run = () => { const q = box.value.trim(); if(!q){ out.innerHTML = ''; if(o.idle) o.idle(out); return; }
    const H = findItems(q, o.items());
    if(!H.length){ out.innerHTML = `<p class="empty">查無「${esc(q)}」。${esc(o.example||'')}</p>`; return; }
    if(H.length===1){ o.show(H[0], out); return; }
    out.innerHTML = `<p class="note">找到 ${H.length} 個${o.what||'項目'}<span class="cosay">，請選擇</span>：</p><div class="copick">${H.slice(0,30).map((x,i)=>`<button type="button" class="btn" data-i="${i}">${esc(x.name)}</button>`).join('')}</div>`;
    out.querySelectorAll('.copick button').forEach(b=>b.onclick = ()=>{ const x = H[+b.dataset.i]; box.value = x.name; o.show(x, out); landOn(out); syncUrl(); }); };
  if($(o.button)) $(o.button).onclick = run;
  box.addEventListener('keydown', e=>{ if(e.key==='Enter' && !e.isComposing) run(); });
  return run;
}
// a group of choices: one chosen (string) or several (Set, never empty); onPick redraws
function seg(id, value, onPick){ const many = value instanceof Set;
  $(id).querySelectorAll('button').forEach(b=>{ const v = b.dataset.v; b.classList.toggle('on', many ? value.has(v) : v===String(value));
    b.onclick = ()=>{ if(many){ if(value.has(v)){ if(value.size > 1) value.delete(v); } else value.add(v); onPick(value); } else onPick(v); }; }); }
// ---------- file download ----------
const IN_CLAUDE = !!(window.claude && window.claude.use);
let dlPromise = null;
function getDL(){
  if(!IN_CLAUDE) return Promise.resolve(null);
  if(!dlPromise) dlPromise = Promise.race([
    window.claude.use('downloads').catch(()=>null),
    new Promise(r=>setTimeout(()=>r(null), 12000))
  ]);
  return dlPromise;
}
getDL();
function notify(msg, isErr){
  let t = document.getElementById('toast');
  if(!t){ t = document.createElement('div'); t.id = 'toast'; document.body.appendChild(t); }
  t.className = isErr ? 'err' : '';
  t.textContent = msg; t.style.display = 'block';
  clearTimeout(notify._t); notify._t = setTimeout(()=>{ t.style.display = 'none'; }, isErr ? 15000 : 8000);
}
async function saveFile(filename, blob){
  if(IN_CLAUDE){
    const dl = await getDL();
    if(!dl){ notify('這個檢視畫面目前無法下載檔案（下載功能沒有啟用）。請改用登入 claude.ai 後的網頁版開啟，或聯絡製作者。', true); return; }
    try{
      notify('請在跳出的視窗按「允許／下載」確認存檔…');
      await dl.save({filename, data:blob});
      notify(`已下載：${filename}（請到電腦的「下載」資料夾查看）`);
    }catch(err){
      const code = err && err.code;
      if(code==='declined') notify('已取消下載。');
      else if(code==='rate_limited') notify('前一個下載確認視窗還沒處理完，請稍候再試。', true);
      else notify(`下載失敗（${code || (err && err.message) || '未知原因'}）。`, true);
    }
    return;
  }
  // opened as a local file: plain browser download
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href), 2000);
  notify(`已下載：${filename}（請到電腦的「下載」資料夾查看）`);
}

// rows -> CSV that Excel opens correctly (BOM, CRLF, quotes): head = titles, rows = arrays
function csv(name, head, rows){ const q = v => v==null ? '' : /[",\n]/.test(String(v)) ? '"' + String(v).replace(/"/g,'""') + '"' : String(v);
  return saveFile(name, new Blob(['\ufeff' + [head].concat(rows).map(r=>r.map(q).join(',')).join('\r\n')], {type:'text/csv;charset=utf-8'})); }
// ---------- layout ----------
// first section of each tab = the white "lead" panel; a segmented control placed right after a section's title/note moves up beside the title
document.querySelectorAll('.tab').forEach(t=>{ const c = t.querySelector(':scope > .card'); if(c) c.classList.add('lead'); });
document.querySelectorAll('.card > h2').forEach(h=>{
  let n = h.nextElementSibling;
  while(n && n.matches('p.note, p.legend')) n = n.nextElementSibling;
  if(!n || !n.matches('.seg')) return;
  const w = document.createElement('div'); w.className = 'chead';
  h.parentNode.insertBefore(w, h); w.appendChild(h); w.appendChild(n);
});
// wide screens: the header is fixed; the page keeps room for its height
(function(){
  const hd = document.querySelector('header'), fit = () => document.documentElement.style.setProperty('--hh', hd.offsetHeight + 'px');
  if(window.ResizeObserver) new ResizeObserver(fit).observe(hd);
  addEventListener('resize', fit); fit();
})();
// ---------- pages and their addresses: #/t2?d=2026-12-24&r=12&q=... ----------
const hashTab = () => { const h = location.hash.replace(/^#\/?/, '').split('?')[0]; return Object.prototype.hasOwnProperty.call(RENDER, h) ? h : ''; };
function hashOf(t){ const p = new URLSearchParams();
  if(byRange(t)){ if(DAY!==lastDay()) p.set('d', DAY); if(selRange.value!==(CFG.range0||'1d')) p.set('r', selRange.value); if(selRange.value==='custom'){ p.set('a', dFrom.value); p.set('b', dTo.value); } }
  Object.entries((CFG.ask||{})[t]||{}).forEach(([k,id])=>{ const v = $(id).value.trim(); if(v) p.set(k, v); });
  return '#/' + t + (String(p) ? '?' + p : ''); }
function readHash(){ const p = new URLSearchParams(location.hash.split('?')[1] || ''), day = k => /^\d{4}-\d\d-\d\d$/.test(p.get(k)||'') && !isNaN(new Date(p.get(k))) ? p.get(k) : '', t = hashTab();
  if(byRange(t)){ let v = p.get('r') || CFG.range0 || '1d'; if(![...selRange.options].some(o=>o.value===v) || (v==='custom' && !(day('a') && day('b')))) v = CFG.range0 || '1d';
    selRange.value = v; if(v==='custom'){ dFrom.value = day('a'); dTo.value = day('b'); } selDateIn.value = day('d') || lastDay(); syncCustom(); applyDate(); }
  Object.entries((CFG.ask||{})[t]||{}).forEach(([k,id])=>{ const e = $(id); e.value = (p.get(k)||'').slice(0,60); if(e.tagName==='SELECT' && e.selectedIndex < 0) e.selectedIndex = 0; }); }
const syncUrl = () => { if(!cur) return; const h = hashOf(cur); if(h!==location.hash) try{ history.replaceState(null, '', h); }catch(e){} };
function go(t){ if(t!==cur){ try{ history.pushState(null, '', hashOf(t)); }catch(e){} } show(t); navOpen(false); window.scrollTo(0, 0); }
function draw(){ updateBar(); RENDER[cur](); }
function show(t){ cur = t;
  document.querySelectorAll('#nav > button').forEach(b=>{ const on = b.dataset.t===t; b.classList.toggle('on', on); if(on) b.setAttribute('aria-current','page'); else b.removeAttribute('aria-current'); });
  document.querySelectorAll('.tab').forEach(s=>s.classList.toggle('on', s.id===t));
  draw(); $('ptitle').textContent = $('qPage').textContent = tabTitle(t); document.title = `${tabTitle(t)}｜${CFG.name}`; buildToc(); }
// the line under the tool bar, the state of the date buttons, and the ribbon
function updateBar(){ const on = byRange(cur), k = DAYS.indexOf(DAY);
  document.body.classList.toggle('fixedpage', !on);
  $('asof').innerHTML = on ? `資料日期 <b>${esc(DAY)}</b>（週${WEEK[new Date(DAY+'T00:00:00').getDay()]}）　統計期間 <b>${esc(rangeLabel())}</b>` : '本頁內容不隨資料日期與統計期間變動';
  $('meta').textContent = `最後更新 ${CFG.updated}｜資料來源：${srcText()}`;
  $('dPrev').disabled = k <= 0; $('dNext').disabled = $('dLast').disabled = k >= DAYS.length-1;
  document.querySelectorAll('#rngSeg button').forEach(b=>{ const x = b.dataset.r===selRange.value; b.classList.toggle('on', x); b.setAttribute('aria-pressed', x); });
  // five figures: {t name, code, s small text, y figure, ch change, unit, d decimals, title}
  $('ribbon').innerHTML = (CFG.ribbon ? CFG.ribbon(DAY) : []).map(r=>`<div class="rb" title="${esc(r.title||'')}"><span class="t"><b>${esc(r.t)}</b> <span>${esc(r.code||'')}</span></span><span class="s">${esc(r.s||'')}</span><span class="y">${esc(r.y==null ? '—' : r.y)}</span><span class="c ${r.ch>0?'up':r.ch<0?'down':'flat'}">${r.ch==null ? '' : !r.ch ? '持平' : `${r.ch>0?'▲':'▼'}${f2(Math.abs(r.ch), r.d==null ? 2 : r.d)}<small> ${esc(r.unit||'bp')}</small>`}</span></div>`).join(''); }
// narrow screens: the index opens over the page; a choice, a tap outside or Esc closes it
function navOpen(on, back){ if(document.body.classList.contains('navopen')===on) return; document.body.classList.toggle('navopen', on); $('navBtn').setAttribute('aria-expanded', on);
  if(on) document.querySelector('#nav > button.on').focus({preventScroll:true}); else if(back) (document.body.classList.contains('qon') ? $('qTab') : $('navBtn')).focus({preventScroll:true}); }
$('navBtn').onclick = () => navOpen(true);
$('navBack').onclick = () => navOpen(false, true);
document.addEventListener('keydown', e=>{ if(e.key==='Escape') navOpen(false, true); });
// ---------- sections of the open page (under its name in the left index) ----------
const RAIL = matchMedia('(min-width:901px)');
const tabTitle = t => document.querySelector(`#nav > button[data-t="${t}"]`).textContent;
const headText = h => { const c = h.cloneNode(true); c.querySelectorAll('.ti').forEach(x=>x.remove()); return c.textContent.replace(/\u2060/g,'').trim(); };
const heads = t => [...document.querySelectorAll(`#${t} .card h2`)];
let TOC = [];
function buildToc(){
  const box = $('toc'), hs = !(CFG.toc||[]).includes(cur) ? [] : heads(cur).filter(h=>h.offsetParent!==null && headText(h)), names = hs.map(h=>h.dataset.toc || headText(h));   // data-toc: a short name for a long title
  const b = document.querySelector('#nav > button.on'); if(b.nextElementSibling!==box) b.after(box);
  box.style.display = hs.length > 1 ? '' : 'none';
  if(TOC.map(x=>x.n).join('|')!==names.join('|') || TOC.some((x,i)=>x.h!==hs[i])){
    TOC = hs.map((h,i)=>({h, n:names[i], b:Object.assign(document.createElement('button'), {type:'button', textContent:names[i]})}));
    box.replaceChildren(...TOC.map(x=>x.b));
    TOC.forEach((x,i)=>x.b.onclick = ()=>{ navOpen(false); goTo(x.h, i===0); });
  }
  spy();
}
const goTo = (h, first) => { const how = matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth';
  if(first) window.scrollTo({top:0, behavior:how}); else h.closest('.card').scrollIntoView({behavior:how, block:'start'}); };
function spy(){
  if(!TOC.length) return;
  const end = window.scrollY + innerHeight >= document.documentElement.scrollHeight - 4 && window.scrollY > 0;
  let k = 0; TOC.forEach((x,i)=>{ if(x.h.getBoundingClientRect().top < innerHeight*.3) k = i; }); if(end) k = TOC.length - 1;
  TOC.forEach((x,i)=>{ const on = i===k; if(x.b.classList.contains('on')===on) return; x.b.classList.toggle('on', on); if(on) x.b.setAttribute('aria-current','true'); else x.b.removeAttribute('aria-current');
    if(on){ const n = $('nav'), a = x.b.getBoundingClientRect(); if(a.bottom > innerHeight - 8) n.scrollTop += a.bottom - innerHeight + 40; else if(a.top < 60 && k > 0) n.scrollTop -= 60 - a.top + 40; } });
}
addEventListener('scroll', spy, {passive:true});
RAIL.addEventListener('change', ()=>navOpen(false));
{ let due = 0; new MutationObserver(()=>{ if(!due) due = setTimeout(()=>{ due = 0; if(!document.body.classList.contains('pdf-mode')) buildToc(); }, 120); }).observe($('maincol'), {subtree:true, childList:true, attributes:true, attributeFilter:['style','hidden']}); }// ---------- calendar ----------
// events: {d:'2026-12-24', k:kind, t:title, x:detail line, v:figure at the right, u:its unit, plan:true (dashed), id:opens details, tip}
// kinds:  {A:{t:'公開市場操作', c:'--cal-a', look:'tint'|'quiet'|'solid'}}; detail(event) -> html
const CAL = {k:null, b:null, y:null, m:null, hl:null};
function calendar(o){
  const K = o.kinds, all = o.events.slice().sort((a,b)=>a.d<b.d?-1:a.d>b.d?1:0), now = new Date(), tdy = todayIso, iso = d => `${d.getFullYear()}-${pad2(d.getMonth()+1)}-${pad2(d.getDate())}`;
  if(!CAL.k) CAL.k = new Set(Object.keys(K)); if(CAL.y==null){ CAL.y = now.getFullYear(); CAL.m = now.getMonth(); }
  const again = () => calendar(o), ym = `${CAL.y}-${pad2(CAL.m+1)}`, ev = all.filter(e=>CAL.k.has(e.k)), phone = () => matchMedia('(max-width:640px)').matches, how = matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth';
  const wd = d => WEEK[new Date(d+'T00:00:00').getDay()], md = d => `${+d.slice(5,7)}/${+d.slice(8)}`, away = d => { const n = Math.round((new Date(d+'T00:00:00') - new Date(tdy+'T00:00:00'))/864e5); return n===0 ? '今天' : n===1 ? '明天' : `${n} 天後`; };
  $('calKind').innerHTML = Object.keys(K).map(k=>`<button type="button" data-v="${k}"><span class="kchip" style="--k:var(${K[k].c})"></span>${K[k].t}<span class="kn">${all.filter(e=>e.k===k && e.d.slice(0,7)===ym).length}</span></button>`).join('');
  seg('calKind', CAL.k, again);
  $('calNav').querySelectorAll('button').forEach(b=>b.onclick = ()=>{ const v = +b.dataset.v, d = v ? new Date(CAL.y, CAL.m+v, 1) : now; CAL.y = d.getFullYear(); CAL.m = d.getMonth(); CAL.hl = null; again(); $('cal').classList.add(v < 0 ? 'mvb' : 'mvf'); });
  $('cal').className = ''; $('calTitle').innerHTML = `${CAL.m+1} 月<small>${CAL.y}</small>`;
  const byDay = {}; ev.forEach(e=>(byDay[e.d] = byDay[e.d] || []).push(e));
  const chip = e => `<div class="ev ${K[e.k].look||'tint'}${e.plan?' plan':''}${e.id?' bi':''}${e.id && e.id===CAL.b?' on':''}"${e.id?` tabindex="0" role="button" aria-expanded="${e.id===CAL.b}" data-b="${esc(e.id)}"`:''} style="--k:var(${K[e.k].c})" title="${esc(e.tip||e.t)}"><span class="eh"><b>${esc(e.t)}</b>${e.v!=null ? `<em>${esc(e.v)}<small>${esc(e.u||'')}</small></em>` : ''}</span>${e.x ? `<span class="x">${esc(e.x)}</span>` : ''}</div>`;
  const start = new Date(CAL.y, CAL.m, 1); start.setDate(1-start.getDay()); const end = new Date(CAL.y, CAL.m+1, 0); end.setDate(end.getDate()+6-end.getDay());
  const wk = ev.some(e=>e.d>=iso(start) && e.d<=iso(end) && '日六'.includes(wd(e.d)));   // no weekend events: narrow weekend columns
  let h = [...WEEK].map(w=>`<div class="h">${w}</div>`).join('');
  for(const d = new Date(start); d <= end; d.setDate(d.getDate()+1)){ const k = iso(d), de = byDay[k] || [], off = o.closed && o.closed(k);
    h += `<div class="d${d.getMonth()!==CAL.m?' out':de.length?' has':''}${d.getDay()%6===0?' we':''}${k===tdy?' today':''}${k===CAL.hl?' hl':''}${off?' off':''}" data-d="${k}"><div class="n"><span>${d.getDate()}</span>${k===tdy?'<i>今天</i>':''}${off?`<u>${esc(off)}</u>`:''}</div>${de.map(chip).join('')}${de.length?`<div class="dots">${de.map(e=>`<i style="--k:var(${K[e.k].c})"></i>`).join('')}</div>`:''}</div>`; }
  const dp = $('calD'); $('cal').after(dp); $('cal').innerHTML = `<div class="cal mon${wk?'':' slim'}">${h}</div>`;
  const ag = Object.keys(byDay).filter(k=>k.slice(0,7)===ym).sort();   // phones: dots in the month, the events listed below it
  $('calAg').innerHTML = ag.length ? `<div class="cal ag">${ag.map(k=>`<div class="agd${k===tdy?' today':''}" id="ag-${k}"><div class="agh">${md(k)}（${wd(k)}）${k===tdy?'<span>今天</span>':''}</div>${byDay[k].map(chip).join('')}</div>`).join('')}</div>` : '<p class="note">這個月沒有符合勾選類別的事件。</p>';
  $('cal').querySelectorAll('.d.has').forEach(el=>el.addEventListener('click', ()=>{ const t = phone() && $('ag-'+el.dataset.d); if(t) t.scrollIntoView({behavior:how, block:'start'}); }));
  document.querySelectorAll('#cal .ev.bi, #calAg .ev.bi').forEach(el=>el.onclick = x=>{ x.stopPropagation(); CAL.b = CAL.b===el.dataset.b ? null : el.dataset.b; again(); if(CAL.b) $('calD').scrollIntoView({behavior:how, block:phone() ? 'start' : 'nearest'}); });
  const sel = CAL.b && all.find(e=>e.id===CAL.b); dp.innerHTML = sel && o.detail ? `<div class="issbox" style="border-left-color:var(${K[sel.k].c})">${o.detail(sel)}</div>` : '';
  if(phone() && sel){ const on = $('calAg').querySelector('.ev.on'); if(on) on.after(dp); }
  const lim = new Date(now); lim.setDate(lim.getDate()+30); const up = ev.filter(e=>e.d>=tdy && e.d<=iso(lim)), days = {}; up.forEach(e=>(days[e.d] = days[e.d] || []).push(e));
  $('calUpNote').textContent = `${tdy} 至 ${iso(lim)}，共 ${up.length} 項（依上方勾選的類別）。`;
  $('calUp').innerHTML = Object.keys(days).map(d=>`<div class="ad${d===tdy?' today':''}"><div class="adh"><b>${md(d)}</b><span>週${wd(d)}</span><i>${away(d)}</i></div><div class="adl">${days[d].map(e=>`<div class="ai${e.id?' bi':''}"${e.id?` tabindex="0" role="button" data-b="${esc(e.id)}" data-d="${e.d}"`:''} style="--k:var(${K[e.k].c})"><span class="ak">${K[e.k].t}${e.plan?'<small>預定</small>':''}</span><b>${esc(e.t)}</b><em>${e.v!=null ? esc(e.v)+' '+esc(e.u||'') : ''}</em><span class="am">${esc(e.x||'')}</span></div>`).join('')}</div></div>`).join('') || '<p class="note">未來 30 天沒有符合勾選類別的事件。</p>';
  const openAt = (d,b) => { CAL.y = +d.slice(0,4); CAL.m = +d.slice(5,7)-1; CAL.b = b; CAL.hl = b ? null : d; again(); const el = b ? $('calD') : phone() ? $('ag-'+d) : $('cal').querySelector(`.d[data-d="${d}"]`); if(el) el.scrollIntoView({behavior:how, block:b?'start':'center'}); };
  $('calUp').querySelectorAll('.ai.bi').forEach(el=>el.onclick = ()=>openAt(el.dataset.d, el.dataset.b));
  // the next event of every kind, whatever is ticked
  $('calNext').style.setProperty('--n', Math.min(6, Object.keys(K).length));
  $('calNext').innerHTML = Object.keys(K).map(k=>{ const L = all.filter(e=>e.k===k && e.d>=tdy), e = L[0], n = e ? L.filter(x=>x.d===e.d).length : 0;
    return e ? `<button type="button" data-k="${k}" data-d="${e.d}" style="--k:var(${K[k].c})"><span class="nk">${K[k].t}</span><b>${away(e.d)}</b><span class="nd">${md(e.d)}（${wd(e.d)}）</span><span class="nt">${esc(e.t)}${n>1?` 等 ${n} 項`:''}</span></button>` : `<div class="none" style="--k:var(${K[k].c})"><span class="nk">${K[k].t}</span><b>–</b><span class="nt">日期尚未公告</span></div>`; }).join('');
  $('calNext').querySelectorAll('button').forEach(b=>b.onclick = ()=>{ CAL.k.add(b.dataset.k); openAt(b.dataset.d, null); });
}
// ---------- print / PDF (A4) ----------
const pageStyle = document.createElement('style'); document.head.appendChild(pageStyle);
const srcText = () => (CFG.src||{})[cur] || (CFG.src||{}).all || '';
const stamp = () => { const n = new Date(), pad = x=>String(x).padStart(2,'0'); return `${n.getFullYear()}-${pad(n.getMonth()+1)}-${pad(n.getDate())} ${pad(n.getHours())}:${pad(n.getMinutes())}`; };
function setPage(){
  pageStyle.textContent = `@page{size:A4 ${$('selOrient').value};margin:12mm 10mm 14mm;
    @bottom-left{content:"資料來源：${srcText()}";font-size:8pt;color:#555}
    @bottom-right{content:"第 " counter(page) " 頁／共 " counter(pages) " 頁";font-size:8pt;color:#555}}`;
}
$('selOrient').onchange = setPage;
function beforePrint(){
  const tabName = document.querySelector('#nav > button.on').textContent, byDate = byRange(cur);
  $('phead').innerHTML = `<div class="p1"><h1><small>${esc(CFG.name)}</small>${esc(tabName)}</h1><div class="pm">`
    + (byDate ? `資料日期 <b>${esc(DAY)}</b>　統計期間 <b>${esc(periodText())}</b>` : `資料更新 <b>${esc(CFG.updated)}</b>`)
    + `<br>資料來源 ${esc(srcText())}<br>產出時間 ${stamp()}</div></div>`;
  // charts: print a still image so they fit the page
  Object.entries(charts).forEach(([id,c])=>{
    const box = $(id).parentNode; let img = box.querySelector('img.pimg');
    if(!img){ img = document.createElement('img'); img.className='pimg'; box.appendChild(img); }
    img.src = c.toBase64Image('image/png', 1);
  });
}
// what only makes sense on a screen is taken off the paper: hints on what to click, empty search boxes, closed lists. The long
// explanations move to one list of notes at the end. Returns a function that puts everything back
const HINT = /點選|點一下|點圖|點直條|直條可|再點|點事件|點該|點公|點已|點 ?FOMC|點欄位|點「|點可|滑鼠|可切換|可選擇|選擇年|複選|可只看|按「|收合|展開|輸入/;
function tidyNote(html){
  const L = html.replace(/（依上方[^）]*）/g, '').match(/[^。；]*[。；]?/g).filter(Boolean), keep = L.filter(x=>!HINT.test(x.replace(/<[^>]*>/g,''))), n = (h,re)=>(h.match(re)||[]).length;
  const out = keep.join('').trim().replace(/；$/, '。');
  return n(out,/<span/g)===n(out,/<\/span/g) ? out : html; }
function paperPrep(){
  const sec = document.querySelector('.tab.on'), undo = [], notes = [], seen = el => el.offsetHeight > 0;
  const off = el => { if(el && !el.classList.contains('poff')){ el.classList.add('poff'); undo.push(()=>el.classList.remove('poff')); } };
  const cardOf = id => $(id) && $(id).closest('.card');
  sec.querySelectorAll('.card[data-lookup]').forEach(c=>{ if(!$(c.dataset.lookup).value.trim()) off(c); });   // search boxes nobody has used
  sec.querySelectorAll('button.fold[aria-expanded="false"]').forEach(b=>off(b.closest('h3') || b));
  sec.querySelectorAll('h3,p').forEach(h=>{ if(!h.children.length && /^點選/.test(h.textContent.trim())) off(h); });
  sec.querySelectorAll('.card').forEach(c=>{ if(!seen(c)) return;   // choices made in the menus of a card, when they are not the default
    const F = [...c.querySelectorAll('.row label.c select')].filter(x=>x.selectedIndex > 0 && x.closest('.card')===c).map(x=>`${x.closest('label').firstChild.textContent.trim()}：${x.options[x.selectedIndex].text}`);
    if(F.length){ const p = document.createElement('p'); p.className = 'note pfil'; p.textContent = F.join('　'); (c.querySelector('h2,.chead') || c.firstChild).after(p); undo.push(()=>p.remove()); } });
  sec.querySelectorAll('.note').forEach(n=>{ if(n.classList.contains('pfil') || n.querySelector('div,table,select,button:not(.nmore)')) return;
    const was = n.innerHTML, full = n.querySelector('.nfull'), card = n.closest('.card'), h = card && card.querySelector('h2');
    if(full && seen(n)){ const t = tidyNote(full.innerHTML).replace(/<i class="ti">.*?<\/i>/g,''); if(t) notes.push([h ? headText(h) : '', t]); }
    n.querySelectorAll('.nmore,.nfull').forEach(x=>x.remove());
    n.innerHTML = tidyNote(n.innerHTML); undo.push(()=>{ n.innerHTML = was; });
    if(!n.textContent.trim()) off(n); });
  if(notes.length){ const c = document.createElement('div'); c.className = 'card long pnotes' + (notes.length < 3 ? ' one' : ''); c.innerHTML = '<h2>附註</h2><ol>' + notes.map(([h,t])=>`<li><b>${esc(h)}</b>${t}</li>`).join('') + '</ol>'; sec.append(c); undo.push(()=>c.remove()); }
  return () => undo.reverse().forEach(f=>f()); }
// tables on paper: one line per row when that fits, with smaller figures if needed (down to 8.5 px), else the cells wrap
function fitTables(){ document.querySelectorAll('.tab.on .tw > table').forEach(t=>{ const w = t.parentNode.clientWidth; if(!w) return; t.classList.add('fitn');
  let f = 11; const over = () => t.offsetWidth > w + 1; while(over() && f > 8.5){ f -= .5; t.style.fontSize = f + 'px'; t.querySelectorAll('th,td').forEach(c=>{ c.style.fontSize = f + 'px'; c.style.paddingLeft = c.style.paddingRight = (f < 10 ? 2.5 : 4) + 'px'; }); }
  if(over()) t.classList.remove('fitn'); }); }
// the browser's own print command: light colours, still charts
let PRINTING = null;
window.addEventListener('beforeprint', ()=>{ if(PRINTING) return; const root = document.documentElement, theme = root.dataset.theme, anim = window.Chart ? Chart.defaults.animation : null;
  root.dataset.theme = 'light'; if(window.Chart) Chart.defaults.animation = false; setPage();
  const land = $('selOrient').value === 'landscape', main = document.querySelector('main'), body = document.body.classList;   // same layout as the PDF button
  body.add('pdf-mode','paper'); body.toggle('pdf-land', land); main.style.width = land ? '1180px' : '820px';
  draw(); beforePrint(); const undo = paperPrep(); fitTables(); Object.values(charts).forEach(c=>{ try{ c.resize(); c.update('none'); }catch(e){} }); beforePrint();
  PRINTING = () => { undo(); body.remove('pdf-mode','paper','pdf-land'); main.style.width = ''; if(theme) root.dataset.theme = theme; else delete root.dataset.theme; if(window.Chart) Chart.defaults.animation = anim; draw(); }; });
window.addEventListener('afterprint', ()=>{ if(PRINTING){ PRINTING(); PRINTING = null; } });
// The claude.ai viewer does not allow the browser print dialog, so the page builds an A4 PDF itself.
function loadScript(src){
  return new Promise((ok,fail)=>{ const s=document.createElement('script'); s.src=src; s.onload=ok; s.onerror=()=>fail(new Error('load '+src)); document.head.appendChild(s); });
}
async function ensurePdfLibs(){
  if(!window.html2canvas) await loadScript('https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js');
  if(!(window.jspdf && window.jspdf.jsPDF)) await loadScript('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js');
}
function textImage(text, widthPx, align){ // Chinese text rendered as an image (PDF fonts lack Chinese)
  const c = document.createElement('canvas'), k = 3; c.width = widthPx*k; c.height = 16*k;
  const g = c.getContext('2d'); g.scale(k,k); g.fillStyle = '#555'; g.font = '9px "IBM Plex Sans","PingFang TC","Microsoft JhengHei",sans-serif';
  g.textBaseline = 'middle'; g.textAlign = align; g.fillText(text, align==='right'?widthPx:0, 8);
  return c.toDataURL('image/png');
}
const sleep = ms => new Promise(r=>setTimeout(r,ms));
async function makePdf(){
  const need = CFG.printNeeds && CFG.printNeeds(cur); if(need){ notify(need); return; }   // e.g. a lookup page with nothing looked up
  // claude.ai link: only viewers who are allowed to download files (signed in) can get the PDF
  if(IN_CLAUDE){
    notify('檢查下載權限中…');
    const dl = await getDL();
    if(!dl){ notify('目前此版本不支援列印/PDF 功能'); return; }
  }
  let pdfBlob = null, pdfName = '';
  await buildPdf(b=>{ pdfBlob = b.blob; pdfName = b.name; });
  if(pdfBlob) await saveFile(pdfName, pdfBlob);
}
async function buildPdf(done){
  let pdfBlob = null, pdfName = '';
  const btn = $('bPrint'), label = btn.textContent;
  btn.disabled = true; btn.textContent = '產生 PDF 中…';
  const orient = $('selOrient').value;
  const main = document.querySelector('main');
  const prevAnim = window.Chart ? Chart.defaults.animation : null;
  let undo = null;
  const PHONE_UA = /iPhone|iPad|Android|Mobile/.test(navigator.userAgent), vp = document.querySelector('meta[name=viewport]'), vp0 = vp && vp.content;   // phones: the paper gets the desktop layout
  const root = document.documentElement, theme = root.dataset.theme;   // the PDF is always drawn in the light colours
  try{
    await ensurePdfLibs();
    if(window.Chart) Chart.defaults.animation = false;
    if(PHONE_UA && vp){ vp.content = 'width=1240'; await sleep(200); }
    root.dataset.theme = 'light';
    document.body.classList.add('pdf-mode'); document.body.classList.toggle('pdf-land', orient==='landscape');
    main.style.width = orient==='portrait' ? '820px' : '1180px';
    beforePrint();
    draw();
    undo = paperPrep(); fitTables();
    await sleep(150);
    // make every chart re-measure its box in the PDF layout before capture
    Object.values(charts).forEach(c=>{ try{ c.resize(); c.update('none'); }catch(e){} });
    await sleep(250);

    const rootTop = main.getBoundingClientRect().top, rootW = main.offsetWidth;
    const sec = document.querySelector('.tab.on');
    const yOf = el => { const q = el.getBoundingClientRect(); return [q.top-rootTop, q.bottom-rootTop]; }, vis = el => el.offsetHeight > 0;
    const flat = el => el.classList.contains('card') || !el.querySelector('.card') ? [el] : [...el.children].flatMap(flat);   // cards side by side or in a wrapper count one by one
    const blocks = [$('phead'), ...sec.children].flatMap(flat).filter(vis).map(yOf);

    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF({orientation:orient, unit:'mm', format:'a4'});
    const PW = pdf.internal.pageSize.getWidth(), PH = pdf.internal.pageSize.getHeight();
    const M = 10, TOP2 = 15, FOOT = 10, mmPerPx = (PW - 2*M) / rootW, room = first => (PH - (first ? M : TOP2) - FOOT - 3) / mmPerPx;

    // where a page may end: between cards (preferred), before a sub-heading, or between rows of a long table, whose column names are then repeated
    const cuts = [];
    blocks.forEach((b,i)=>{ if(blocks[i+1]) cuts.push({e:b[1]+2, n:blocks[i+1][0]-1, w:.25}); });
    sec.querySelectorAll('.card h3.sub-h').forEach(h=>{ if(!vis(h)) return; const y = yOf(h)[0], c = yOf(h.closest('.card')); if(y - c[0] > 120) cuts.push({e:y-6, n:y-6, w:.12}); });
    const subs = [...sec.querySelectorAll('h3.sub-h')].filter(vis).map(h=>yOf(h)[0]);   // a sub-heading stays with what follows it
    sec.querySelectorAll('.card .chartbox, .card .qwrap, .card .tw').forEach(x=>{ if(!vis(x) || x.parentNode.closest('.qwrap,.tw')) return; const [a,b] = yOf(x), c = yOf(x.closest('.card')); if(a - c[0] > 300 && !subs.some(h=>h < a && a - h < 130)) cuts.push({e:a-3, n:a-3, w:.05}); if(c[1] - b > 60) cuts.push({e:b+2, n:b+2, w:.05}); });
    sec.querySelectorAll('.tw > table').forEach(t=>{ if(!vis(t)) return; const R = [...t.tBodies].flatMap(x=>[...x.rows]).filter(vis), hd = t.tHead && vis(t.tHead) ? yOf(t.tHead) : null;
      if(R.length > 8) R.forEach((x,i)=>{ if(i >= 2 && i < R.length-3){ const y = yOf(x)[1]; cuts.push({e:y, n:y, w:0, hd}); } }); });
    sec.querySelectorAll('.agl .ad, #cal .cal > div, .pnotes li').forEach(x=>{ if(vis(x) && !x.closest('.pnotes')){ const y = yOf(x)[1]; cuts.push({e:y, n:y, w:0}); } });
    const end = blocks[blocks.length-1][1] + 2, pages = []; let y0 = blocks[0][0], head = null;
    while(y0 < end - 4 && pages.length < 400){ const U = room(!pages.length) - (head ? head[1]-head[0] : 0), lim = y0 + U; let c = null;
      if(end > lim){ let best = 0; cuts.forEach(k=>{ if(k.e > y0 + 60 && k.e <= lim){ const v = (k.e-y0)/U + k.w; if(v >= best){ best = v; c = k; } } }); c = c || {e:lim, n:lim}; }
      pages.push([y0, c ? c.e : end, head]); if(!c) break; y0 = c.n; head = c.hd || null; }

    const src = `資料來源：${srcText()}　產出時間：${stamp()}`, run = `${CFG.name}｜${document.querySelector('#nav > button.on').textContent}` + (byRange(cur) ? `｜資料日期 ${DAY}` : '');
    const footW = (PW - 2*M) / mmPerPx;
    // a long page (e.g. three months of trades) is taller than a browser canvas can be: capture it in parts, each holding whole PDF pages
    const PART = PHONE_UA ? 4400 : 10000, heads = new Map();   // phones allow smaller canvases only
    const crop = (cv, y, h) => { const p = document.createElement('canvas'); p.width = cv.width; p.height = Math.max(1, Math.round(h)); const g = p.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0,0,p.width,p.height); g.drawImage(cv, 0, Math.round(y), cv.width, p.height, 0, 0, cv.width, p.height); return p.toDataURL('image/jpeg', 0.92); };
    let canvas = null, from = 0, to = -1, px = 2;
    for(let i=0; i<pages.length; i++){
      const [a,b,hd] = pages[i];
      if(b > to){
        from = a; to = b;
        for(let j=i+1; j<pages.length && pages[j][1]-from <= PART; j++) to = pages[j][1];
        canvas = await html2canvas(main, {scale:2, backgroundColor:'#ffffff', logging:false, windowWidth: PHONE_UA ? root.clientWidth : innerWidth, y:from, height:Math.ceil(to-from)});
        px = canvas.width / rootW;
      }
      if(i) pdf.addPage();
      // keep a copy of the column names of tables that run on to the next page
      pages.forEach(p=>{ if(p[2] && !heads.has(p[2][0]) && p[2][0] >= from-1 && p[2][1] <= to+1) heads.set(p[2][0], crop(canvas, (p[2][0]-from)*px, (p[2][1]-p[2][0])*px)); });
      let y = i ? TOP2 : M; const W = PW - 2*M;
      if(i){ pdf.addImage(textImage(run, footW*0.75, 'left'), 'PNG', M, 7, W*0.75, 16*mmPerPx); pdf.setDrawColor(14,28,48); pdf.setLineWidth(.2); pdf.line(M, 12, PW-M, 12); }
      if(hd && heads.has(hd[0])){ const h = (hd[1]-hd[0])*mmPerPx; pdf.addImage(heads.get(hd[0]), 'JPEG', M, y, W, h); y += h; }
      pdf.addImage(crop(canvas, (a-from)*px, (b-a)*px), 'JPEG', M, y, W, (b-a)*mmPerPx);
      pdf.addImage(textImage(src, footW*0.75, 'left'), 'PNG', M, PH - FOOT, (PW-2*M)*0.75, 16*mmPerPx);
      pdf.addImage(textImage(`第 ${i+1} 頁／共 ${pages.length} 頁`, footW*0.25, 'right'), 'PNG', M + (PW-2*M)*0.75, PH - FOOT, (PW-2*M)*0.25, 16*mmPerPx);
    }

    const tabName = document.querySelector('#nav > button.on').textContent.replace(/[／/：:\s]/g,'');
    const filename = `${CFG.name}_${tabName}_${byRange(cur) ? DAY : String(CFG.updated).slice(0,10)}.pdf`;
    pdfBlob = pdf.output('blob'); pdfName = filename;
  } catch(e){
    notify('產生 PDF 失敗：' + (e && e.message ? e.message : e) + '（產生 PDF 需要網路連線）', true);
  } finally {
    if(PHONE_UA && vp && vp.content !== vp0){ vp.content = vp0; await sleep(100); }
    if(undo) undo();
    document.body.classList.remove('pdf-mode', 'pdf-land');
    if(theme) root.dataset.theme = theme; else delete root.dataset.theme;
    main.style.width = '';
    if(window.Chart && prevAnim!=null) Chart.defaults.animation = prevAnim;
    draw();
    btn.disabled = false; btn.textContent = label;
  }
  if(pdfBlob) done({blob:pdfBlob, name:pdfName});
}
$('bPrint').onclick = makePdf;
// ---------- search window (Ctrl/⌘ K or /) ----------
// CFG.search(q, score) -> [[heading, [{b:code, t:name, x:small text, go()}]], ...]; pages and card titles are added here
function searchWindow(){
  const box = $('find'), inp = $('findIn'), list = $('findList'), none = $('findNone');
  if(!box.showModal){ $('findBtn').hidden = true; return; }
  $('findKey').textContent = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘ K' : 'Ctrl K';
  if(CFG.searchHint){ inp.placeholder = CFG.searchHint; }
  let items = [], at = 0;
  const low = s => normQ(s).toLowerCase(), score = (q, ...keys) => Math.max(0, ...keys.map(k=>{ const x = low(k), i = x.indexOf(low(q)); return i<0 ? 0 : x===low(q) ? 4 : i===0 ? 3 : 1; }));
  const best = (rows, n) => rows.filter(x=>x.s).sort((a,b)=>b.s-a.s).slice(0, n);
  const pages = () => [...document.querySelectorAll('#nav > button')].map(b=>({t:b.textContent, go:()=>go(b.dataset.t)}));
  const cards = () => [...document.querySelectorAll('.tab .card h2')].filter(h=>headText(h)).map(h=>{ const tab = h.closest('.tab').id; return {t:headText(h), x:tabTitle(tab), go:()=>{ go(tab); h.closest('.card').scrollIntoView({block:'start'}); }}; });
  function drawList(){ const q = inp.value.trim(), G = !q ? [['頁面', pages()]] : (CFG.search ? CFG.search(q, score) : []).concat([['頁面與圖表', best(pages().concat(cards()).map(p=>({...p, s:score(q, p.t)})), 6)]]);
    items = G.flatMap(g=>g[1]); at = 0; let i = 0;
    list.innerHTML = G.filter(g=>g[1].length).map(([h,rows],k)=>`<div role="group" aria-labelledby="fg${k}"><div class="fg" id="fg${k}">${h}</div>${rows.map(r=>`<div class="fi" role="option" id="fi${i}" data-i="${i++}">${r.b?`<b>${esc(r.b)}</b>`:''}${esc(r.t)}${r.x?`<span>${esc(r.x)}</span>`:''}</div>`).join('')}</div>`).join('');
    none.hidden = items.length > 0; none.textContent = items.length ? '' : '找不到符合的項目，請改用其他關鍵字。'; mark(); }
  function mark(){ list.querySelectorAll('.fi').forEach((el,i)=>{ el.setAttribute('aria-selected', i===at); if(i===at) el.scrollIntoView({block:'nearest'}); }); if(items.length) inp.setAttribute('aria-activedescendant', 'fi'+at); else inp.removeAttribute('aria-activedescendant'); }
  const pick = i => { const x = items[i]; if(x){ box.close(); x.go(); } }, open = () => { if(box.open) return; navOpen(false); inp.value = ''; box.showModal(); drawList(); inp.focus(); };
  $('findBtn').onclick = open; inp.oninput = drawList;
  inp.onkeydown = e => { if(e.isComposing) return;   // Enter that confirms a Chinese word is not a choice
    if(e.key==='ArrowDown' || e.key==='ArrowUp'){ e.preventDefault(); if(items.length){ at = (at + (e.key==='ArrowDown' ? 1 : items.length-1)) % items.length; mark(); } } else if(e.key==='Enter'){ e.preventDefault(); pick(at); } };
  list.onclick = e => { const el = e.target.closest('.fi'); if(el) pick(+el.dataset.i); };
  box.onclick = e => { if(e.target===box) box.close(); };
  document.addEventListener('keydown', e=>{ const typing = e.target.matches && e.target.matches('input,select,textarea'); if((e.metaKey||e.ctrlKey) && e.key.toLowerCase()==='k' || e.key==='/' && !typing && !e.metaKey && !e.ctrlKey && !e.altKey){ e.preventDefault(); open(); } });
}
// ---------- start ----------
// {name, key (prefix in localStorage), updated, days:[ISO, ascending], range0, byRange:[pages], src:{all, t2}, pages:{t1:draw}, ribbon(day), search, ask:{t4:{q:'boxId'}}, toc:[pages], glossary, headTips, printNeeds(page)}
function start(cfg){
  CFG = cfg; DAYS = (cfg.days||[]).slice().sort(); Object.assign(GLOSS, cfg.glossary||{}); Object.assign(HEAD_TIP, cfg.headTips||{}); Object.assign(RENDER, cfg.pages);
  if(!DAYS.length){ $('warn').innerHTML = '<div class="warn" role="alert">資料載入失敗，請確認網路連線後再試一次。<button type="button" class="btn" onclick="location.reload()">重試</button></div>'; document.querySelectorAll('.tab').forEach(t=>{ t.style.display = 'none'; }); return; }
  if(!window.Chart) $('warn').innerHTML = '<div class="warn">圖表元件需要網路連線才能載入，目前只顯示表格。</div>';
  selDateIn.min = dFrom.min = dTo.min = DAYS[0]; selDateIn.max = dFrom.max = dTo.max = lastDay(); selDateIn.value = lastDay(); selRange.value = cfg.range0 || '1d'; applyDate();
  cur = hashTab() || Object.keys(RENDER)[0]; const FIRST = cur;
  selDateIn.onchange = ()=>{ applyDate(); draw(); }; selRange.onchange = ()=>{ syncCustom(); draw(); }; dFrom.onchange = dTo.onchange = ()=>draw();
  document.querySelectorAll('#nav > button').forEach(b=>b.onclick = ()=>go(b.dataset.t));
  $('homeBtn').onclick = ()=>go(Object.keys(RENDER)[0]);
  const step = n => { const d = DAYS[DAYS.indexOf(DAY)+n]; if(d) setDate(d); }; $('dPrev').onclick = ()=>step(-1); $('dNext').onclick = ()=>step(1); $('dLast').onclick = ()=>setDate(lastDay());
  document.querySelectorAll('#rngSeg button').forEach(b=>{ b.title = [...selRange.options].find(o=>o.value===b.dataset.r).text; b.onclick = ()=>setRange(b.dataset.r); });
  ['click','change','keyup'].forEach(k=>document.addEventListener(k, e=>{ if(k!=='keyup' || e.key==='Enter') setTimeout(syncUrl, 0); }));
  addEventListener('popstate', ()=>{ const t = hashTab() || (location.hash ? '' : FIRST); if(!t) return; const other = t!==cur; if(!other && location.hash===hashOf(cur)) return; readHash(); show(t); if(other) window.scrollTo(0, 0); });
  setPage();
// quick bar: copies of 資料日期／統計期間 that drive the controls at the top (and follow them)
(function(){
  const qD = $('qDate'), qR = $('qRange'), qF = $('qFrom'), qT = $('qTo'), qTab = $('qTab'), hd = document.querySelector('header');
  qR.innerHTML = selRange.innerHTML;
  const sync = () => {
    qD.min = selDateIn.min; qD.max = selDateIn.max; qD.value = selDateIn.value;
    qR.value = selRange.value; $('qCustom').hidden = selRange.value!=='custom'; $('qbar').classList.toggle('qc', selRange.value==='custom');
    qF.min = qT.min = dFrom.min; qF.max = qT.max = dFrom.max; qF.value = dFrom.value; qT.value = dTo.value;
    qTab.textContent = '目錄';
  };
  const wrap = (el, after) => { const o = el.onchange; el.onchange = e => { if(o) o.call(el, e); after(); }; };
  [selDateIn, selRange, dFrom, dTo].forEach(el=>wrap(el, sync));
  qD.onchange = () => { if(!qD.value) return; selDateIn.value = qD.value; selDateIn.onchange(); };
  qR.onchange = () => { selRange.value = qR.value; selRange.onchange(); };
  qF.onchange = () => { dFrom.value = qF.value; dFrom.onchange(); };
  qT.onchange = () => { dTo.value = qT.value; dTo.onchange(); };
  document.querySelectorAll('#nav > button').forEach(b=>b.addEventListener('click', sync));
  qTab.onclick = () => navOpen(true);
  // narrow screens: show the bar once the header has scrolled out of view
  const narrow = matchMedia('(max-width:900px)');
  let shown = false;
  const onScroll = () => { const on = narrow.matches && hd.getBoundingClientRect().bottom < 0;
    document.body.classList.toggle('qon', narrow.matches && on);
    if(on && !shown) sync();   // pick up any change made elsewhere while the bar was hidden
    shown = on; };
  addEventListener('scroll', onScroll, {passive:true}); addEventListener('resize', onScroll);
  sync(); onScroll();
})();
// light / dark: follows the device until the reader chooses
(function(){
  const root = document.documentElement, os = matchMedia('(prefers-color-scheme: dark)'), btn = $('themeBtn');
  const isDark = () => root.dataset.theme ? root.dataset.theme==='dark' : os.matches;
  const paint = () => { const t = isDark() ? '切換為淺色畫面' : '切換為深色畫面'; btn.title = t; btn.setAttribute('aria-label', t);
    btn.innerHTML = `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${isDark() ? '<circle cx="8" cy="8" r="3"/><path d="M8 1v1.5M8 13.5V15M1 8h1.5M13.5 8H15M3 3l1 1M12 12l1 1M13 3l-1 1M4 12l-1 1"/>' : '<path d="M13.5 9.6A6 6 0 0 1 6.4 2.5a6 6 0 1 0 7.1 7.1Z"/>'}</svg>`; };
  btn.onclick = () => { root.dataset.theme = isDark() ? 'light' : 'dark'; try{ localStorage.setItem(CFG.key + 'Theme', root.dataset.theme); }catch(e){} paint(); draw(); };
  os.addEventListener('change', () => { paint(); if(!root.dataset.theme) draw(); });
  paint();
})();
// ---------- keyboard and screen-reader support ----------
(function(){
  // Enter / Space work like a click on sortable headers, rows that open details, calendar items and glossary terms
  const KEYED = 'th.s, tr.click, .ev.bi, .ai.bi, .tip';
  document.addEventListener('keydown', e => {
    if(e.key!=='Enter' && e.key!==' ') return;
    const t = e.target; if(!t.matches || !t.matches(KEYED)) return;
    e.preventDefault();
    if(t.matches('.tip')){ (t.querySelector('.ti') || t).click(); return; }
    const box = t.closest('[id]'), sel = t.matches('th.s') ? 'th.s' : t.matches('tr.click') ? 'tr.click' : t.matches('.ai') ? '.ai.bi' : '.ev.bi', i = box ? [...box.querySelectorAll(sel)].indexOf(t) : -1;
    t.click();
    if(!t.isConnected && i >= 0){ const n = document.getElementById(box.id), x = n && n.querySelectorAll(sel)[i]; if(x) x.focus({preventScroll:true}); }   // the table was drawn again: stay on the same item
  });
  document.querySelectorAll('.chartbox canvas').forEach(c => { const card = c.closest('.card'), h = card && card.querySelector('h2');
    let s = (c.closest('.qwrap') || c.closest('.chartbox')).previousElementSibling; while(s && !s.matches('h3')) s = s.previousElementSibling;
    c.setAttribute('role','img'); c.setAttribute('aria-label', '圖表：' + [h, s].filter(Boolean).map(x=>x.textContent.replace('ⓘ','').trim()).join('，')); });
  // choices tell their state; tables wider than the screen fade at the right edge until scrolled to the end
  const edge = w => { const wide = w.scrollWidth > w.clientWidth + 2; w.classList.toggle('sl', wide && w.scrollLeft > 2); w.classList.toggle('sx', wide && w.scrollLeft + w.clientWidth < w.scrollWidth - 2);
    if(wide || w.scrollHeight > w.clientHeight + 2) w.tabIndex = 0; else w.removeAttribute('tabindex'); };
  let due = 0;
  const sync = () => { due = 0;
    document.querySelectorAll('main .seg button').forEach(b => { const v = String(b.classList.contains('on')); if(['v','y','q','g'].some(k=>b.dataset[k]!==undefined) && b.closest('#calNav')===null && b.getAttribute('aria-pressed')!==v) b.setAttribute('aria-pressed', v); });
    document.querySelectorAll('.tab.on .tw').forEach(edge); };
  const ask = () => { if(!due) due = setTimeout(sync, 30); };
  new MutationObserver(ask).observe($('maincol'), {subtree:true, childList:true, attributes:true, attributeFilter:['class','hidden']});
  document.addEventListener('scroll', e => { if(e.target.classList && e.target.classList.contains('tw')) edge(e.target); }, {capture:true, passive:true});
  addEventListener('resize', ask);
})();
  searchWindow();
  if(hashTab()) readHash();
  show(cur);
}
window.Desk = {$, esc, css, fN, f2, fI, fChg, minusOf, toBp, sum, figs, pctOf, pctTxt, table, tipT, noteSet, chart, charts, stackTotals, legendGap, seg, lookup, findItems, normQ, landOn, csv, saveFile, notify, calendar,
  day:()=>DAY, days:()=>DAYS, rangeDays, trendDays, groupDays, rangeLabel, monthsBack, monthly, todayIso, setRange, setDate, go, syncUrl, redraw:()=>draw(), start};
})();
