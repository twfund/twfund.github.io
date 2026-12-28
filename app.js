// Page code: one draw function per page. Everything shared (tables, charts, address, PDF ...) is in desk.js.
(function(){
'use strict';
const {$, esc, css, fN, f2, fI, fChg, toBp, sum, table, noteSet, chart:draw0, seg, lookup, normQ, csv, calendar} = Desk;
const D = window.DATA || {days:[]}, S = D.S || {}, IX = Object.fromEntries((D.days||[]).map((d,i)=>[d,i]));
const md = d => d ? d.slice(5).replace('-','/') : '–', muted = () => css('--muted'), p4 = v => fN(v,4), noPick = '<p class="note">這段期間沒有資料。</p>';
const phone = matchMedia('(max-width:640px)'), onPhone = () => phone.matches && !document.body.classList.contains('pdf-mode');
// day charts on a narrow box: 12/24, or 2026/12 when the range is longer than a year, so that the dates do not run together
function chart(id, cfg, opt){
  const L = cfg.data.labels;
  if(L && /^\d{4}-\d\d-\d\d$/.test(L[0])){ const long = L[0] < Desk.monthsBack(L[L.length-1], 12), o = cfg.options = cfg.options || {}, s = o.scales = o.scales || {}; s.x = s.x || {};
    s.x.ticks = Object.assign({}, s.x.ticks, {callback(v){ const t = String(this.getLabelForValue(v)); return this.chart.width >= 480 || !/^\d{4}-\d\d-\d\d$/.test(t) ? t : long ? t.slice(0,7).replace('-','/') : t.slice(5).replace('-','/'); }}); }
  // lines over time: highest and lowest on each line, the latest figure at its end
  const n = opt && opt.lines && L && L.length > 1 ? cfg.data.datasets.filter(q=>q.data.some(v=>v!=null)).length : 0;
  if(n){ const d = opt.lines.d; cfg.plugins = (cfg.plugins||[]).concat(marks(d)); opt = {...opt, lines:{plain:true, name:q=>`${onPhone() ? short(q.label) : q.label} ${fN(q.data.filter(v=>v!=null).pop(), d)}`, full:q=>q.label, ...opt.lines}};
    if(n===1){ const o = cfg.options = cfg.options || {}; o.layout = {padding:{right:56}}; o.plugins = {...o.plugins, legend:{display:false}}; } }   // the card title names a single line
  return draw0(id, cfg, opt);
}
const short = t => /^0[12] (初級|次級)/.test(t) ? t.slice(3,5) : t;   // names at the line ends on a phone
// a line of text above a chart, for what depends on the data shown
function chartNote(id, text){ const box = $(id).closest('.qwrap') || $(id).closest('.chartbox'); let p = $(id+'-n'); if(!p){ p = document.createElement('p'); p.className = 'note'; p.id = id+'-n'; } if(p.nextElementSibling!==box) box.before(p); p.textContent = text; p.hidden = !text; }
// a table on its own in a card: the first rows, the rest on request
const OPEN = new Set();
function first(id, cols, rows, opt, top=10){
  const el = $(id), open = OPEN.has(id); table(el, cols, rows, {...opt, limit:open ? 0 : top});
  let b = $(id+'-m'); if(!b){ b = document.createElement('button'); b.type = 'button'; b.className = 'more'; b.id = id+'-m'; el.after(b); }
  b.hidden = rows.length <= top; b.textContent = open ? `只看 ${top} 筆` : `顯示全部 ${rows.length} 筆`; b.setAttribute('aria-expanded', open); b.setAttribute('aria-controls', id);
  b.onclick = () => { if(open) OPEN.delete(id); else OPEN.add(id); first(id, cols, rows, opt, top); if(open) el.closest('.card').scrollIntoView({block:'nearest'}); };
}
const val = (k,d) => { const i = IX[d]; return i==null ? null : S[k][i]; };
// the newest figure on or before a day, and the one before it
function at(k, day){ const a = S[k]; let i = IX[day]; while(i>=0 && a[i]==null) i--; if(!(i>=0)) return null; let j = i-1; while(j>=0 && a[j]==null) j--; return {d:D.days[i], v:a[i], p:j<0 ? null : a[j], pd:j<0 ? null : D.days[j]}; }
function band(k, day){ const s = Desk.monthsBack(day,12), v = D.days.map((d,i)=>d>s && d<=day ? S[k][i] : null).filter(x=>x!=null); return v.length ? [Math.min(...v), Math.max(...v)] : null; }
const buttons = (id, L) => { $(id).innerHTML = L.map(([v,t])=>`<button type="button" data-v="${v}">${t||v}</button>`).join(''); };
const pct = (k,t,f=p4) => ({k, t, u:'%', f});
const xy = (rows, i, c, l) => ({label:l, data:rows.map(r=>r[i]), borderColor:css(c)});
const trend = (id, L, T, opt={}) => chart(id, {type:'line', data:{labels:T, datasets:L.map(x=>({label:x.t, data:T.map(d=>val(x.k,d)), borderColor:css(x.c), ...(x.dash ? {borderDash:[5,4]} : {})}))}, options:{scales:{y:{ticks:{color:muted()}}}}}, {lines:{d:4, unit:'%', head:'項目', ...opt}});
// the highest and lowest of each line stand on the chart, the latest at the line end (beside the name when there are several).
// While one line is picked in the table beside the chart, only that line keeps its tags
const marks = d => ({id:'marks', afterDatasetsDraw(ch){
  const {ctx, chartArea:a} = ch;
  const L = ch.data.datasets.map((q,k)=>({q, P:ch.getDatasetMeta(k).data.map((e,i)=>({...e.getProps(['x','y'], true), v:q.data[i]})).filter(p=>p.v!=null && Number.isFinite(p.v))})).filter(x=>x.P.length); if(!L.length || L.length > 7 && ch.$hl==null) return;   // too many lines for tags: only the picked one
  const all = L.flatMap(x=>x.P), used = [];
  ctx.save(); ctx.font = '600 12px "IBM Plex Sans Condensed","IBM Plex Sans","PingFang TC","Microsoft JhengHei",sans-serif'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
  const put = [], ask = [];   // highest figures from the top line down, then lowest from the bottom line up: neighbours then make room for each other
  L.forEach(({q,P})=>{ if(ch.$hl!=null && ch.data.datasets[ch.$hl]!==q) return; let hi = P[0], lo = P[0]; P.forEach(p=>{ if(p.v > hi.v) hi = p; if(p.v < lo.v) lo = p; }); if(hi.v===lo.v) return;
    ask.push([hi,'高',-1,q], [lo,'低',1,q]); });
  ask.sort((u,v)=>u[2]-v[2] || (u[0].y-v[0].y)*-u[2]).forEach(([p,t,dir,q])=>{ const s = t+' '+f2(p.v,d), w = ctx.measureText(s).width+8, H = 16; let best = null;
      for(const gap of [7,15,25,37,51]) for(const dx of [0,-w/2,w/2,-w,w]) for(const up of [dir,-dir]){
        const x = Math.min(Math.max(p.x+dx-w/2, a.left+1), a.right-w-2), y = up<0 ? p.y-gap-H : p.y+gap; if(y < a.top-4 || y+H > a.bottom+1) continue;
        if(used.some(b=>x < b[0]+b[2]+3 && x+w+3 > b[0] && y < b[1]+H+2 && y+H+2 > b[1])) continue;
        const c = gap*.6 + Math.abs(dx)*.1 + (up===dir ? 0 : 8) + all.filter(o=>o.x > x-2 && o.x < x+w+2 && o.y > y-2 && o.y < y+H+2).length*5;
        if(!best || c < best.c) best = {c, x, y, w, up}; }
      if(best){ used.push([best.x, best.y, w]); put.push({...best, s, p, H, col:q.borderColor}); } });
  put.forEach(m=>{ const nx = Math.min(Math.max(m.p.x, m.x), m.x+m.w), ny = m.up<0 ? m.y+m.H : m.y; ctx.strokeStyle = m.col; ctx.lineWidth = 1; if(Math.hypot(nx-m.p.x, ny-m.p.y) > 12){ ctx.beginPath(); ctx.moveTo(m.p.x, m.p.y); ctx.lineTo(nx, ny); ctx.stroke(); }
    ctx.beginPath(); ctx.arc(m.p.x, m.p.y, 3.4, 0, Math.PI*2); ctx.fillStyle = css('--card'); ctx.fill(); ctx.lineWidth = 2; ctx.stroke(); });
  put.forEach(m=>{ ctx.fillStyle = css('--card'); ctx.strokeStyle = m.col; ctx.lineWidth = 1; ctx.beginPath(); ctx.roundRect(m.x, m.y, m.w, m.H, 3); ctx.fill(); ctx.stroke(); ctx.fillStyle = css('--ink'); ctx.fillText(m.s, m.x+4, m.y+m.H/2+.5); });
  if(L.length===1){ const {q,P} = L[0], e = P[P.length-1], y = Math.max(e.y, a.top+12); ctx.fillStyle = q.borderColor; ctx.fillText(f2(e.v,d), a.right+8, y); ctx.fillStyle = muted(); ctx.font = '11px "IBM Plex Sans Condensed","PingFang TC","Microsoft JhengHei",sans-serif'; ctx.fillText('最新', a.right+8, y-15); }
  ctx.restore(); }});
// name at the line end with the latest figure; a short name on a phone. The table beside the chart keeps the full name
const endName = (L, d) => ({name:q=>{ const v = q.data.filter(x=>x!=null).pop(), x = L.find(o=>o.t===q.label); return `${onPhone() ? x.n : x.t} ${fN(v,d)}`; }, full:q=>d===3 && onPhone() ? L.find(o=>o.t===q.label).n : q.label});   // monthly: short in the table as well
// a table that stays closed until it is asked for
function drawer(id, name, n, draw){
  const el = $(id), open = OPEN.has(id); let b = $(id+'-o');
  if(!b){ b = document.createElement('button'); b.type = 'button'; b.className = 'more fold'; b.id = id+'-o'; b.setAttribute('aria-controls', id); el.before(b); }
  el.hidden = !open; b.textContent = open ? `收合${name}` : `展開${name}（${n} 筆）`; b.setAttribute('aria-expanded', open);
  b.onclick = () => { if(open) OPEN.delete(id); else OPEN.add(id); drawer(id, name, n, draw); }; if(open) draw();
}
// a table under a chart: closed until it is asked for
const fold = (id, cols, rows, opt) => drawer(id, {日期:'每日數據', 月份:'每月數據'}[cols[0].t] || '各期結果', rows.length, ()=>table($(id), cols, rows, opt));
const kpi = (k, v, u, ch, vs) => `<div class="kpi"><div class="k">${k}</div><div class="v">${v}<span class="u">${u}</span></div><div class="d">${ch==null ? '' : `<span class="${ch.v>0?'up':ch.v<0?'down':''}">${ch.v>0?'▲':ch.v<0?'▼':'－'} ${ch.t}</span>　`}<span class="vs">${vs}</span></div></div>`;
const bpK = (name, k, day) => { const a = at(k, day); return a ? kpi(name, p4(a.v), '%', a.p==null ? null : {v:a.v-a.p, t:f2(Math.abs(toBp(a.v-a.p)))+' bp'}, `${md(a.d)}，較 ${md(a.pd)}`) : kpi(name, '–', '%', null, '尚無資料'); };
// one curve per day over the same tenors: the chosen day solid, a week and a month before dashed
function curve(id, keys, names, day, what){
  const w = new Date(day+'T00:00:00Z'); w.setUTCDate(w.getUTCDate()-7); const has = d => { let i = IX[D.days.filter(x=>x<=d).pop()]; while(i>=0 && keys.every(k=>S[k][i]==null)) i--; return i>=0 ? D.days[i] : null; };
  const a = has(day), b = has(w.toISOString().slice(0,10)), c = has(Desk.monthsBack(day,1));
  const same = b && c && b!==c && keys.every(k=>{ const x = val(k,b), y = val(k,c); return x==null || y==null || Math.abs(x-y) < .01; });   // the two earlier curves lie on each other: one line, one name
  const line = (d,name,col,dash) => d && {type:'line', label:d, endLabel:name, data:keys.map((k,i)=>({x:i, y:val(k,d)})).filter(p=>p.y!=null), borderColor:css(col), backgroundColor:css(col), borderDash:dash||[], borderWidth:dash?2:2.6, pointRadius:3, tension:.2};
  chart(id, {data:{datasets:[line(a, a && md(a), '--accent'), line(b!==a && b, same ? '1 週、1 個月前' : '約 1 週前', '--yc-wk', [5,3]), line(c!==b && !same && c, '約 1 個月前', '--yc-mo', [2,3])].filter(Boolean)},
    options:{interaction:{mode:'nearest', intersect:true}, plugins:{tooltip:{callbacks:{title:()=>'', label:x=>`${x.dataset.label} ${what} ${names[x.raw.x]}：${p4(x.raw.y)}%`}}},
      scales:{x:{type:'linear', min:-.3, max:names.length-.6, ticks:{color:muted(), maxRotation:0, callback:v=>names[v]||''}, afterBuildTicks:x=>{ x.ticks = names.map((_,i)=>({value:i})); }}, y:{title:{display:true, text:'利率 %', color:muted()}, ticks:{color:muted()}}}}}, {ends:true, curve:{d:4}});
}
const TT = D.T9 || [], TN = TT.map(t=>t+'天'), XK = (D.TX||[]).map((_,i)=>'x'+i);

function t1(){
  const day = Desk.day();
  // the strip at the top already has overnight, TAIBIR 30 days, the balance, USD/TWD and TAIFX3 1 month: the cards add what is not there
  const gap = (name,k,vs) => { const a = at(k,day); return a ? kpi(name, (a.v>0?'+':'')+f2(toBp(a.v)), 'bp', a.p==null ? null : {v:a.v-a.p, t:f2(Math.abs(toBp(a.v-a.p)))+' bp'}, `${md(a.d)}，${vs}`) : kpi(name,'–','bp',null,'尚無資料'); }, n = at('net',day);
  $('kpi1').innerHTML = bpK('TAIBIR 02 90 天','s90',day) + gap('票券 30 天利差','gapps','初級－次級') + (n ? kpi(n.v>=0 ? '央行存單淨釋出' : '央行存單淨收回', f2(Math.abs(n.v),0), '億元', null, `${md(n.d)}，到期－發行`) : kpi('央行存單淨釋出','–','億元',null,'尚無資料'))
    + bpK('SOFR','sofr',day) + bpK('TAIFX3 3 個月','x4',day) + gap('美元與台幣 1 個月利差','gapus','TAIFX3－TAIBIR 02');
  curve('c1t', TT.map(t=>'s'+t), TN, day, 'TAIBIR 02'); curve('c1u', XK, D.TX, day, 'TAIFX3');
  const L = [['隔夜拆款','台幣','成交','on','%','央行'],['TAIBIR 01 30 天','台幣','定盤','p30','%','集保結算所'],['TAIBIR 02 30 天','台幣','定盤','s30','%','集保結算所'],['TAIBIR 02 90 天','台幣','定盤','s90','%','集保結算所'],['TAIBIR 02 180 天','台幣','定盤','s180','%','集保結算所'],['央行存單餘額','台幣','餘額','bal','億','央行'],
    ['SOFR','美元','成交','sofr','%','紐約聯準銀行'],['TAIFX3 1 週','美元','定盤','x1','%','彰銀、農業金庫'],['TAIFX3 1 個月','美元','定盤','x2','%','彰銀、農業金庫'],['TAIFX3 3 個月','美元','定盤','x4','%','彰銀、農業金庫'],['TAIFX3 6 個月','美元','定盤','x7','%','彰銀、農業金庫'],['美元兌台幣','匯率','成交','fx','元','央行（台北外匯收盤）']];
  const show = (v,u) => u==='%' ? p4(v)+'%' : u==='億' ? f2(v,0)+' 億' : fN(v,3)+' 元';
  const wide = [{k:'n',t:'項目',l:1,fx:1},{k:'c',t:'幣別',l:1},{k:'k',t:'性質',l:1},{k:'v',t:'最新',f:(v,r)=>v==null ? '–' : show(v,r.u),em:1},{k:'ch',t:'變動',f:(v,r)=>v==null ? '–' : r.u==='%' ? fChg(toBp(v),2)+' bp' : r.u==='億' ? fChg(v,0)+' 億' : fChg(v,3)+' 元'},{k:'p',t:'前一筆',f:(v,r)=>v==null ? '–' : show(v,r.u)},{k:'lo',t:'近 1 年最低',f:(v,r)=>v==null ? '–' : show(v,r.u)},{k:'hi',t:'近 1 年最高',f:(v,r)=>v==null ? '–' : show(v,r.u)},{k:'d',t:'資料日期',l:1},{k:'src',t:'來源',l:1}], pick = k => wide.find(c=>c.k===k);
  table($('tb1'), onPhone() ? ['n','v','ch','d','src','p','lo','hi'].map(pick) : wide,
    L.map(([n,c,k,key,u,src])=>{ const a = at(key,day), r = band(key,day); return {n, c, k, u, src, v:a&&a.v, p:a&&a.p, ch:a&&a.p!=null ? a.v-a.p : null, d:a ? a.d : '–', lo:r&&r[0], hi:r&&r[1]}; }), {noSort:true});
  const T = Desk.trendDays(); chart('c1b', {type:'line', data:{labels:T, datasets:[{label:'未到期餘額', data:T.map(d=>val('bal',d)), borderColor:css('--s1')}]}, options:{scales:{y:{ticks:{color:muted()}}}}}, {lines:{d:0, unit:'億'}});
}

phone.addEventListener('change', ()=>{ if($('t1').classList.contains('on')) t1(); });

// step series: the rate in force on each day
const step = (rows, i) => D.days.map(d=>{ let v = null; for(const r of rows){ if(r[0]<=d) v = r[i]; else break; } return v; });
if(D.days.length){ const less = (a,b) => S[a].map((v,i)=>v==null || S[b][i]==null ? null : v-S[b][i]); S.gapps = less('p30','s30'); S.gapus = less('x2','s30'); S.net = less('due','iss'); S.cd28 = step(D.cdrate, 2); const a = D.ncda.filter(r=>r[0]==='364').map(r=>[r[1], r[4]]).sort((x,y)=>x[0]<y[0]?-1:1); S.n364 = D.days.map(()=>null); a.forEach(([d,v])=>{ if(IX[d]!=null) S.n364[IX[d]] = v; }); }
const L2 = [{k:'on',t:'隔夜拆款',n:'隔夜',c:'--s1'},{k:'w1',t:'1 週拆款',n:'1 週',c:'--c-mkt-o'},{k:'s30',t:'TAIBIR 02 30 天',n:'30 天',c:'--s2'},{k:'s90',t:'TAIBIR 02 90 天',n:'90 天',c:'--s3'},{k:'cd28',t:'央行 28 天存單',n:'存單',c:'--s4'}], SEL2 = new Set(['on','s30','s90','cd28']);
// monthly averages: a kind first, then the tenors of that kind
// several kinds at a time: one colour for each kind, its longer tenor dashed
const LK = {'拆款':[{i:1,t:'拆款',n:'拆款',c:'--s1'}],
  '商業本票':[{i:2,t:'本票發行 1–30 天',n:'本票發行 30',c:'--c-iss'},{i:3,t:'本票次級 1–30 天',n:'本票次級 30',c:'--s2'},{i:4,t:'本票次級 31–90 天',n:'本票次級 90',c:'--s2',dash:1}],
  '可轉讓定存單':[{i:5,t:'定存單 1–90 天',n:'存單 90',c:'--s3'},{i:6,t:'定存單 91–180 天',n:'存單 180',c:'--s3',dash:1}], '公債附條件':[{i:7,t:'附條件 1–30 天',n:'附條件 30',c:'--s4'},{i:8,t:'附條件 31–90 天',n:'附條件 90',c:'--s4',dash:1}]};
const KM = new Set(Object.keys(LK)), SELM = new Set(['1','3','5','7']);   // kinds shown; tenors picked, also of kinds that are off at the moment
buttons('seg2', L2.map(x=>[x.k,x.t])); buttons('seg2k', Object.keys(LK).map(k=>[k]));
const mmRows = () => { const T = Desk.rangeDays(), one = T.length < 200, a = (one ? Desk.monthsBack(Desk.day(),36) : T[0]).slice(0,7), b = Desk.day().slice(0,7); return D.mm.filter(r=>r[0]>=a && r[0]<=b); };
// monthly rows [month, ...] of the months the chosen range touches; the current month comes out weeks later, so a short range shows the latest one there is
const inRange = all => { const R = Desk.rangeDays(), m = d => d.slice(0,7), upTo = R.length ? all.filter(r=>r[0]<=m(R[R.length-1])) : [], hit = upTo.filter(r=>r[0]>=m(R[0])), rows = hit.length ? hit : upTo.slice(-1), n = rows.length;
  return {rows, note: !n ? '這段期間沒有資料。' : !hit.length ? `所選區間的月份還沒公布，改顯示最近一個月：${rows[0][0]}。` : n===1 ? `月資料，${rows[0][0]}。` : `月資料，${rows[0][0]} 至 ${rows[n-1][0]}。`}; };
const span = (id, rows) => { const n = rows.length; if(!n) return chartNote(id, '這段期間沒有資料。'); const a = rows[0][0], b = rows[n-1][0]; chartNote(id, `月資料，${a} 至 ${b}${Desk.rangeDays().length < 200 ? '；所選區間較短時仍列出近 3 年' : ''}。`); const h = $(id).closest('.qgrid') && $(id).closest('.qgrid').querySelector('.qtab th:nth-child(3)'); if(h) h.textContent = onPhone() ? '漲跌 bp' : `自 ${a} 漲跌 bp`;   // a phone has the months in the line above the chart
   };
const monthLine = (id, L, rows, o={}) => { chart(id, {type:'line', data:{labels:rows.map(r=>r[0]), datasets:L.map(x=>({...xy(rows, x.i, x.c, x.t), ...(x.dash ? {borderDash:[5,4]} : {})}))}, options:{scales:{y:{ticks:{color:muted()}}}}}, {lines:{d:3, unit:'%', head:'項目', ...o}}); span(id, rows); };
// rates that change a few times a year: the chart has its own length, or follows the range of the page
const LONG = [['r','依上方區間'],['5','近 5 年'],['10','近 10 年'],['all','全部']], CP = {'1月':'--c-mkt-o','3月':'--c-iss','6月':'--s4','9月':'--muted','1年':'--s1','2年':'--s2','3年':'--s3'}, SELP = new Set(['1年','2年','3年']); let KP = '固定', RP = '5', RF = '5';
buttons('seg2pt', Object.keys(CP).map(t=>[t,t==='1月'||t==='3月'||t==='6月'||t==='9月' ? t.replace('月',' 個月') : t.replace('年',' 年')])); buttons('seg2pk', [['固定','固定利率'],['機動','機動利率']]); buttons('seg2pr', LONG); buttons('seg5r', LONG);
function postal(){
  seg('seg2pt', SELP, postal); seg('seg2pk', KP, v=>{ KP = v; postal(); }); seg('seg2pr', RP, v=>{ RP = v; postal(); });
  const day = Desk.day(), a = RP==='all' ? '' : RP==='r' ? null : Desk.monthsBack(day, RP*12).slice(0,7), all = D.post.filter(r=>r[0]<=day.slice(0,7)), W = a==null ? inRange(D.post).rows : all.filter(r=>r[0]>=a), ix = t => D.PT.indexOf(t)+1+(KP==='固定' ? 0 : 7), S1 = D.PT.filter(t=>SELP.has(t));
  noteSet($('n2p'), `資料來源：中央銀行「主要銀行存放款利率」（中華郵政公司）。一般額度牌告利率，每月月底${W.length ? `，${W[0][0]} 至 ${W[W.length-1][0]}` : ''}。`, `資料來源：中央銀行「主要銀行存放款利率」中的中華郵政公司，一般額度（未達 500 萬元），每月一個數字，為月底的牌告利率，不是調整的確切日期。1 個月至 9 個月為定期存款，1 年至 3 年為定期儲蓄存款。央行目前公布到 ${D.postc}；之後的月份取自央行「金融機構牌告利率」，本站沒有讀到的月份留空。固定利率自 1995 年起才有完整資料。`);
  chart('c2p', {type:'line', data:{labels:W.map(r=>r[0]), datasets:S1.map(t=>({label:t, stepped:true, spanGaps:true, borderColor:css(CP[t]), data:W.map(r=>r[ix(t)])}))}, options:{scales:{y:{ticks:{color:muted()}}}}}, {lines:{d:3, unit:'%', head:'年期'}});
  let p = null; const C = []; all.filter(r=>S1.some(t=>r[ix(t)]!=null)).forEach(r=>{ if(p && S1.some(t=>r[ix(t)]!==p[ix(t)])){ const o = {m:r[0]}; S1.forEach(t=>{ const v = r[ix(t)], q = p[ix(t)]; o[t] = v; o['c'+t] = v==null || q==null ? null : toBp(v-q); }); C.push(o); } p = r; });
  const R = C.filter(o=>W.length && o.m>=W[0][0]); drawer('tb2ps', '歷次調整', R.length, ()=>table($('tb2ps'), [{k:'m',t:'月份',l:1}].concat(S1.flatMap(t=>[{k:t, t:'利率', g:t, u:'%', f:v=>fN(v,3)},{k:'c'+t, t:'漲跌', g:t, u:'bp', f:v=>fChg(v,1)}])), R, {sort:'m', empty:'這段期間沒有調整'}));
}
function fedRate(){
  seg('seg5r', RF, v=>{ RF = v; fedRate(); }); const day = Desk.day(), F = D.fedr.filter(r=>r[0]<=day), a = RF==='all' ? F[0][0] : RF==='r' ? Desk.trendDays()[0] : Desk.monthsBack(day, RF*12), R = F.filter(r=>r[0]>=a), T = new Set([a, day, ...R.map(r=>r[0])]);
  const x0 = Date.parse(a), x1 = Date.parse(day), n = Math.min(400, Math.round((x1-x0)/864e5)); for(let i = 1; i < n; i++) T.add(new Date(x0+(x1-x0)*i/n).toISOString().slice(0,10));   // even steps in time between the changes
  const L = [...T].sort(), of = i => { let j = -1; return L.map(d=>{ while(j+1<F.length && F[j+1][0]<=d) j++; return j<0 ? null : F[j][i]; }); }, e = F[F.length-1], dir = r => r[1][0]==='-' ? '降息' : '升息', bp = r => r[1].replace(/^-/, '').replace('-','–'), lv = r => r[2]===r[3] ? f2(r[2],2) : `${f2(r[2],2)}–${f2(r[3],2)}`;
  noteSet($('n5r'), `資料來源：美國聯準會。${day===D.days[D.days.length-1] ? '目前' : day} ${lv(e)}%，最近一次為 ${e[0]} ${dir(e)} ${bp(e)} bp。圖上期間升息 ${R.filter(r=>r[1][0]!=='-').length} 次、降息 ${R.filter(r=>r[1][0]==='-').length} 次。`, `聯邦資金利率目標，美國聯準會公布，1990 年 7 月起。2008 年 12 月 16 日起為區間，圖上畫出上限與下限；之前是單一目標，兩條線重疊。日期為聯準會調整紀錄上的美國日期，近年為生效日，即決議次日。`);
  chart('c5r', {type:'line', data:{labels:L, datasets:[['上限',3,'--s1'],['下限',2,'--s2']].map(([t,i,c])=>({label:t, stepped:true, borderColor:css(c), data:of(i)}))}, options:{scales:{y:{min:0,ticks:{color:muted()}}}}}, {lines:{d:3, unit:'%', head:'目標區間'}});
  drawer('tb5r', '歷次升降息', R.length, ()=>table($('tb5r'), [{k:'d',t:'日期（美國）',l:1},{k:'w',t:'升降',l:1,f:v=>`<span class="${v==='升息' ? 'up' : 'down'}">${v==='升息' ? '▲' : '▼'} ${v}</span>`},{k:'b',t:'幅度',u:'bp',f:v=>esc(v),sv:r=>parseFloat(r.b)},{k:'l',t:'調整後目標',u:'%',f:v=>esc(v),sv:r=>r.h}], R.map(r=>({d:r[0], w:dir(r), b:bp(r), l:lv(r), h:r[3]})), {sort:'d', empty:'這段期間沒有升降息'}));
}
function t2(){
  postal();
  seg('seg2', SEL2, t2); const T = Desk.trendDays(); trend('c2', L2.filter(x=>SEL2.has(x.k)), T, endName(L2, 4));
  drawer('tb2', '每日數據', T.length, ()=>table($('tb2'), [{k:'d',t:'日期',l:1},pct('on','隔夜拆款'),{k:'ch',t:'漲跌',u:'bp',f:v=>fChg(v,2)},pct('w1','1 週拆款'),pct('w2','2 週拆款'),pct('s10','TAIBIR 02 10 天'),pct('s30','30 天'),pct('s90','90 天'),pct('s180','180 天'),pct('cd28','央行 28 天存單',v=>fN(v,3))],
    T.map(d=>{ const o = {d}; for(const k of ['on','w1','w2','s10','s30','s90','s180','cd28']) o[k] = val(k,d); const i = IX[d]; o.ch = i>0 && o.on!=null && S.on[i-1]!=null ? toBp(o.on-S.on[i-1]) : null; return o; }), {sort:'d'}));
  // a kind that is switched on always brings a line: its first tenor when none of its own is picked
  seg('seg2k', KM, t2); KM.forEach(k=>{ if(!LK[k].some(x=>SELM.has(String(x.i)))) SELM.add(String(LK[k][0].i)); });
  const Q = inRange(D.mm), M = Q.rows, LM = Object.keys(LK).filter(k=>KM.has(k)).flatMap(k=>LK[k]), VM = new Set(LM.map(x=>String(x.i)).filter(i=>SELM.has(i)));
  buttons('seg2m', LM.map(x=>[x.i,x.t])); seg('seg2m', VM, ()=>{ LM.forEach(x=>{ const i = String(x.i); if(VM.has(i)) SELM.add(i); else SELM.delete(i); }); Object.keys(LK).forEach(k=>{ if(KM.has(k) && !LK[k].some(x=>SELM.has(String(x.i)))) KM.delete(k); }); t2(); });
  monthLine('c2m', LM.filter(x=>VM.has(String(x.i))), M, endName(LM, 3)); chartNote('c2m', Q.note);
  const N3 = v=>fN(v,3); drawer('tb2m', '月平均數據', M.length, ()=>table($('tb2m'), [{k:'d',t:'月份',l:1},pct('1','拆款',N3),{k:'2',t:'1–30 天發行',g:'商業本票',u:'%',f:N3},{k:'3',t:'1–30 天次級',g:'商業本票',u:'%',f:N3},{k:'4',t:'31–90 天次級',g:'商業本票',u:'%',f:N3},{k:'5',t:'1–90 天',g:'可轉讓定存單',u:'%',f:N3},{k:'6',t:'91–180 天',g:'可轉讓定存單',u:'%',f:N3},{k:'7',t:'1–30 天',g:'公債附條件',u:'%',f:N3},{k:'8',t:'31–90 天',g:'公債附條件',u:'%',f:N3}], M.map(r=>{ const o = {d:r[0]}; r.forEach((v,i)=>{ if(i) o[i] = v; }); return o; }), {sort:'d'}));
  const last = (rows,n) => rows.slice().reverse().slice(0,n);
  table($('tb2c'), [{k:'0',t:'生效日',l:1},pct('1','7 天',N3),pct('2','28 天',N3),pct('3','91 天',N3),pct('4','182 天',N3)], last(D.cdrate,12).map(r=>({...r})), {noSort:true});
  table($('tb2p'), [{k:'0',t:'生效日',l:1},pct('1','重貼現',N3),pct('2','擔保放款融通',N3),pct('3','短期融通',N3)], last(D.policy,12).map(r=>({...r})), {noSort:true});
}

// ---------- posted quotes ----------
const HC = {'華票':'--s1','國票':'--s2','兆銀':'--s3','土銀':'--s4'}, QN = {pri_cp2:'初級 CP2',pri_cp1:'初級 CP1',pri_ba:'初級 BA',bill_buy:'票券買入',bill_sell:'票券賣出',bill_rp:'票券 RP',bill_rs:'票券 RS',bond_rp:'債券 RP',bond_rs:'債券 RS'};
const qOf = (c,i) => D.quotes.filter(q=>q.c===c && q.i===i);
const qAt = q => { const day = Desk.day(), newest = day===D.days[D.days.length-1]; const L = q.d.filter(r=>newest || r[0]<=day); return L.length ? L[L.length-1] : null; };   // quotes read after the last business day belong to the newest day
// chg: beside each figure that differs from the quote before it, the change in bp
const qPrev = (q, r) => { const i = q.d.indexOf(r); return i > 0 ? q.d[i-1] : null; };
const qLast = (q, r) => { for(let i = q.d.indexOf(r); i > 0; i--) if(D.QT.some((t,k)=>{ const a = q.d[i][k+1], b = q.d[i-1][k+1]; return a!=null && b!=null && a!==b; })) return q.d[i][0]; return null; };
function quoteTable(el, noteEl, c, item, opt={}){
  const R = qOf(c,item).map(q=>({q, r:qAt(q)})).filter(x=>x.r), T = D.QT.filter((t,i)=>R.some(x=>x.r[i+1]!=null));
  const mv = (x,t) => { const p = qPrev(x.q, x.r), k = D.QT.indexOf(t)+1; return p && p[k]!=null && x.r[k]!=null && p[k]!==x.r[k] ? toBp(x.r[k]-p[k]) : null; }, moved = new Set(T.filter(t=>R.some(x=>mv(x,t)!=null)));
  const L = R.map(x=>[x.q.h, qLast(x.q, x.r), x.q.d.indexOf(x.r), x.q.d[0][0]]), was = L.filter(l=>l[1]).map(l=>`${l[0]} ${l[1]}`), one = L.filter(l=>!l[1] && !l[2]).map(l=>l[0]), same = L.filter(l=>!l[1] && l[2]).map(l=>`${l[0]}自 ${l[3]} 收錄以來沒有變動`);
  if(!R.length) noteSet($(noteEl), `${Desk.day()} 以前沒有這個項目的牌告，請選較近的日期。`);
  else noteSet($(noteEl), `${opt.onClick ? '點報價行可看走勢，可複選。' : ''}牌告利率，不是成交價。變動數（bp）為與前一次牌告的差。${was.length ? `最近一次變動：${was.join('、')}。` : ''}`, `牌告利率，不是成交價；實際承作依各家議定。利率旁的變動數是和前一次牌告比較，單位 bp，沒有變動就不顯示。${[...was.map(t=>'最近一次變動：'+t), ...same, ...(one.length ? [`${one.join('、')}在這一天以前沒有牌告紀錄，無法比較`] : [])].join('；')}。${R.some(x=>x.q.h==='兆銀') ? '兆銀為兆豐銀行，不是兆豐票券。' : ''}${R.some(x=>x.q.h==='國票') ? '國票網頁不標報價日，以抓取日表示。' : ''}`);
  table($(el), [{k:'h',t:'報價行',l:1,fx:1}].concat(T.map(t=>({k:'q'+t, t:t+'天', u:'%', f:(v,o)=>!moved.has(t) ? fN(v,3) : `${fN(v,3)}<span class="qmv">${o['m'+t]==null ? '' : fChg(o['m'+t], o['m'+t]%1 ? 1 : 0)+' bp'}</span>`})), {k:'d',t:'牌告日期',l:1}), R.map(x=>{ const o = {h:x.q.h, d:x.r[0]}; D.QT.forEach((t,i)=>{ o['q'+t] = x.r[i+1]; o['m'+t] = mv(x,t); }); return o; }), {noSort:true, empty:'沒有報價', ...opt});
  return {R, T};
}
const SELT = new Set(['p','s']); buttons('seg3s', [['p','TAIBIR 01 初級'],['s','TAIBIR 02 次級']]);
const SEL3 = new Set(['30']), C3 = {'10':'--c-mkt-o','30':'--s1','60':'--c-iss','90':'--s2','180':'--s3','360':'--s4'};
let Q3 = 'bond_rp', SELH = new Set(['10','30','90','180']); const HT = {'10':'--c-mkt-o','30':'--s1','90':'--s2','180':'--s3','360':'--s4'};
buttons('seg3t', ['10','30','60','90','180','360'].map(t=>[t,t+'天'])); buttons('seg3q', ['pri_cp2','bill_buy','bill_sell','bill_rp','bond_rp','bond_rs'].map(k=>[k,QN[k]])); buttons('seg3h', Object.keys(HT).map(t=>[t,t+'天']));
// dollar quotes of one or more houses, every tenor. Colour: the tenor (in-between ones dashed); with two houses the second is dotted
const HU = {'10':['--c-mkt-o'],'20':['--c-mkt-o',1],'30':['--s1'],'60':['--c-iss'],'90':['--s2'],'120':['--s2',1],'150':['--s3',1],'180':['--s3'],'270':['--s4',1],'360':['--s4']}, H2 = ['華票','國票'];
function usdTrend(id, item, houses, sel, T){
  const end = T[T.length-1], newest = end===D.days[D.days.length-1], many = houses.length > 1, Q = houses.map(h=>{ const q = qOf('USD', item).find(x=>x.h===h); return {h, q, L:(q ? q.d : []).filter(r=>r[0]>=T[0] && (newest || r[0]<=end))}; });
  const days = [...new Set(Q.flatMap(x=>x.L.map(r=>r[0])))].sort();
  chart(id, {type:'line', data:{labels:days, datasets:Q.flatMap(({h,L})=>{ const o = Object.fromEntries(L.map(r=>[r[0],r])), dot = many && h===H2[1]; return !L.length ? [] : Object.keys(HU).filter(t=>sel.has(t)).map(t=>{ const k = D.QT.indexOf(t)+1, dash = dot ? HU[t][1] ? [8,3,2,3] : [.5,4] : HU[t][1] ? [5,4] : null; return {label:(many ? h+' ' : '')+t+'天', data:days.map(d=>o[d] ? o[d][k] : null), borderColor:css(HU[t][0]), spanGaps:true, ...(dash ? {borderDash:dash} : {}), ...(dot ? {borderCapStyle:'round'} : {})}; }).filter(x=>x.data.some(v=>v!=null)); })}, options:{scales:{y:{ticks:{color:muted()}}}}}, {lines:{d:3, unit:'%', head:'天期'}});
  return Q;
}
const quoteTrend = (id, q, sel, T) => { const end = T[T.length-1], newest = end===D.days[D.days.length-1], L = (q ? q.d : []).filter(r=>r[0]>=T[0] && (newest || r[0]<=end)); chart(id, {type:'line', data:{labels:L.map(r=>r[0]), datasets:Object.keys(HT).filter(t=>sel.has(t)).map(t=>xy(L, D.QT.indexOf(t)+1, HT[t], t+'天'))}, options:{scales:{y:{ticks:{color:muted()}}}}}, {lines:{d:3, unit:'%', head:'天期'}}); return L; };
// Mega Bills' quotes for TAIBIR: [day, time, first issue x 9, buying x 9, selling x 9]
const MB = {pri:['初級',2], buy:['次級買入',11], sell:['次級賣出',20], mid:['次級中價',0]}, SELB = new Set(['10','30','90','180']); let KB = 'pri';
const mbv = (r, k, i) => k==='mid' ? (r[11+i]==null || r[20+i]==null ? null : (r[11+i]+r[20+i])/2) : r[MB[k][1]+i];
buttons('seg3b', Object.keys(MB).map(k=>[k,MB[k][0]])); buttons('seg3u', Object.keys(HT).map(t=>[t,t+'天']));
function mbCard(T, day){
  seg('seg3b', KB, v=>{ KB = v; t3(); }); seg('seg3u', SELB, t3); const all = D.mb || [], newest = day===D.days[D.days.length-1], L = all.filter(r=>newest || r[0]<=day), r = L[L.length-1], G = L.filter(x=>x[0]>=T[0]), few = G.length < 2;
  $('n3b').textContent = r ? `${r[0]} 報價（${r[1].slice(0,5)} 報出）。兆票為兆豐票券，不是兆豐銀行。這是兆票報給集保計算 TAIBIR 的利率，不是牌告，也沒有 RP；中價為買入與賣出的平均。單位：%。` : `兆票報價自 ${all.length ? all[0][0] : '2026-12-28'} 起收錄，請選較近的日期。`;
  $('tb3b').hidden = !r; if(r) table($('tb3b'), [{k:'n',t:'項目',l:1,fx:1}].concat(TT.map((t,i)=>({k:'q'+i, t:t+'天', f:(v,o)=>fN(v, o.d)}))), Object.keys(MB).map(k=>{ const o = {n:MB[k][0], d:k==='mid' ? 4 : 3}; TT.forEach((t,i)=>o['q'+i] = mbv(r,k,i)); return o; }), {noSort:true});
  $('h3b').hidden = !r; $('w3b').hidden = few; $('m3b').hidden = !few || !r; $('m3b').textContent = `走勢圖從 ${all.length ? all[0][0] : '–'} 起逐日累積，所選區間有 2 天以上的報價才會顯示。`;
  if(!few) chart('c3b', {type:'line', data:{labels:G.map(x=>x[0]), datasets:Object.keys(HT).filter(t=>SELB.has(t)).map(t=>({label:t+'天', data:G.map(x=>mbv(x, KB, TT.indexOf(t))), borderColor:css(HT[t])}))}, options:{scales:{y:{ticks:{color:muted()}}}}}, {lines:{d:KB==='mid' ? 4 : 3, unit:'%', head:'天期'}});
}
function t3(){
  seg('seg3t', SEL3, t3); seg('seg3s', SELT, t3); seg('seg3q', Q3, v=>{ Q3 = v; t3(); }); seg('seg3h', SELH, t3); const T = Desk.trendDays(), day = Desk.day();
  // one tenor: a colour for each market; several: a colour for each tenor, and 02 dashed when both markets are shown
  const Z = Object.keys(C3).filter(t=>SEL3.has(t)), many = Z.length > 1, two = SELT.size > 1;
  trend('c3', Z.flatMap(t=>[{k:'p'+t, t:many ? `01 ${t}天` : `01 初級 ${t}天`, c:many ? C3[t] : '--s1'},{k:'s'+t, t:many ? `02 ${t}天` : `02 次級 ${t}天`, c:many ? C3[t] : '--s2', dash:many && two}]).filter(x=>SELT.has(x.k[0])), T);
  $('n3t').hidden = !(many && two);
  const row = (n,p) => { const o = {n}; TT.forEach(t=>o[t] = p(t)); return o; }, A = k => at(k,day);
  table($('tb3'), [{k:'n',t:`項目`,l:1,fx:1}].concat(TT.map(t=>({k:t, t:t+'天', f:(v,r)=>r.n.startsWith('漲跌') ? fChg(v,2) : r.n.includes('bp') ? (v>0 ? '+' : '')+f2(v,2) : p4(v)}))), [row('01 初級 %',t=>A('p'+t).v), row('漲跌 bp',t=>{ const a = A('p'+t); return toBp(a.v-a.p); }), row('02 次級 %',t=>A('s'+t).v), row('漲跌 bp',t=>{ const a = A('s'+t); return toBp(a.v-a.p); }), row('初級－次級 bp',t=>toBp(A('p'+t).v-A('s'+t).v))], {noSort:true});
  mbCard(T, day);
  const {R, T:QTn} = quoteTable('tb3q','n3q','TWD',Q3);
  chart('c3q', {type:'line', data:{labels:QTn.map(t=>t+'天'), datasets:R.map(x=>({label:x.q.h, data:QTn.map(t=>x.r[D.QT.indexOf(t)+1]), borderColor:css(HC[x.q.h]), spanGaps:true}))}, options:{scales:{y:{ticks:{color:muted()}}}}}, {dots:true}); 
  $('n3r').textContent = '圖為上表各家牌告的期限比較；沒有報價的天期直接連線。';
  const H = quoteTrend('c3h', qOf('TWD',Q3).find(q=>q.h==='華票'), SELH, T); $('n3h').textContent = Q3==='bill_rp' ? '華票沒有票券 RP 牌告，請在上一張卡片選其他項目。' : `項目：${QN[Q3]}（隨上一張卡片切換）。華票網站只提供最近約 19 天，自 2026-11-30 起逐日累積。${H.length ? '' : '這段期間沒有資料。'}`;
  const M = mmRows(); monthLine('c3r', [{i:7,t:'1–30 天',c:'--s1'},{i:8,t:'31–90 天',c:'--s2'}], M); monthLine('c3n', [{i:5,t:'1–90 天',c:'--s1'},{i:6,t:'91–180 天',c:'--s2'}], M);
  table($('tb3r'), [{k:'0',t:'日期',l:1},{k:'1',t:'天期',l:1,f:v=>v+'天'},pct('4','附條件利率'),{k:'5',t:'附條件金額',u:'億',f:v=>v==null ? '–' : f2(v/100)}], D.tbrp.filter(r=>r[4]!=null).slice().reverse().map(r=>({...r})), {noSort:true, empty:'尚無成交'});
  const n = D.nq['土銀|TWD'], o = ['1月','2月','3月','4月','5月','6月','7月','8月','9月','10月','11月','1年']; $('n3n').innerHTML = n ? `<b>牌告</b>利率，${n.date} 讀取。單位：%。` : ''; if(n) table($('tb3n'), [{k:'0',t:'存期',l:1},pct('1','牌告利率',v=>fN(v,3))], n.r.slice().sort((a,b)=>o.indexOf(a[0])-o.indexOf(b[0])).map(r=>({...r})), {noSort:true});
}

const C4 = {'28':'--c-mkt-o','91':'--s1','182':'--s2','273':'--s4','364':'--s3'}, SEL4 = new Set(['91','182','364']); buttons('seg4t', Object.keys(C4).map(t=>[t,t+' 天']));
let G4 = 'w', N4 = '364', R4 = 'd'; buttons('seg4r', [['d','每日'],['m','每月']]); buttons('seg4d', [['w','按週'],['m','按月']]); buttons('seg4n', [['364','364 天'],['2y','2 年']]);
const tenor = t => t.endsWith('y') ? t.slice(0,-1)+' 年' : t+' 天';
function t4(){
  seg('seg4d', G4, v=>{ G4 = v; t4(); }); seg('seg4n', N4, v=>{ N4 = v; t4(); }); const day = Desk.day(), T = Desk.trendDays(), b = at('bal',day), i = at('iss',day), u = at('due',day);
  if(b){ const net = (val('due',b.d)||0)-(val('iss',b.d)||0), yr = at('bal', Desk.monthsBack(day,12));
    $('kpi4').innerHTML = kpi('未到期餘額', f2(b.v,0), '億元', {v:b.v-b.p, t:f2(Math.abs(b.v-b.p),0)+' 億'}, `${md(b.d)}，較 ${md(b.pd)}`) + kpi('當日發行', f2(i.v,0), '億元', null, md(i.d)) + kpi('當日到期', f2(u.v,0), '億元', null, md(u.d)) + kpi(net>=0 ? '淨釋出' : '淨收回', f2(Math.abs(net),0), '億元', null, `${md(b.d)}，到期－發行`) + (yr ? kpi('較 1 年前', (b.v>yr.v?'+':'')+f2(b.v-yr.v,0), '億元', null, yr.d) : '');
    const I = D.iss[b.d] || []; $('n4i').textContent = `${b.d} 發行的存單。單位：億元、%。`; table($('tb4i'), [{k:'t',t:'天期',l:1},pct('1','利率',v=>fN(v,3)),{k:'2',t:'金額',u:'億',f:v=>f2(v)}], I.map(r=>({...r, t:tenor(r[0])})).concat(I.length ? [{_sum:true, t:'合計', 2:I.reduce((s,r)=>s+r[2],0)}] : []), {noSort:true, empty:'當日沒有發行'}); }
  chart('c4b', {type:'line', data:{labels:T, datasets:[{label:'未到期餘額', data:T.map(d=>val('bal',d)), borderColor:css('--s1')}]}, options:{scales:{y:{ticks:{color:muted()}}}}}, {lines:{d:0, unit:'億'}});
  const G = Desk.groupDays(T), tot = (g,k) => g.days.reduce((s,d)=>s+(val(k,d)||0),0);
  chart('c4f', {type:'bar', data:{labels:G.map(g=>g.key), datasets:[{label:'發行', backgroundColor:css('--s1'), data:G.map(g=>tot(g,'iss'))},{label:'到期', backgroundColor:css('--s3'), data:G.map(g=>tot(g,'due'))}]}, options:{scales:{y:{ticks:{color:muted()}}}}}, {short:true, focus:'none'});
  fold('tb4f', [{k:'d',t:'日期',l:1},{k:'i',t:'發行',u:'億',f:v=>f2(v)},{k:'u',t:'到期',u:'億',f:v=>f2(v)},{k:'n',t:'淨釋出',u:'億',f:v=>v==null ? '–' : f2(v),em:1},{k:'b',t:'餘額',u:'億',f:v=>f2(v)}], T.map(d=>{ const i = val('iss',d), u = val('due',d); return {d, i, u, n:i==null||u==null ? null : u-i, b:val('bal',d)}; }), {sort:'d'});
  const E = Object.entries(D.due.due).sort(), g = {}; E.forEach(([d,v])=>{ let k = d.slice(0,7); if(G4==='w'){ const x = new Date(d+'T00:00:00Z'); x.setUTCDate(x.getUTCDate()-(x.getUTCDay()+6)%7); k = x.toISOString().slice(0,10); } g[k] = (g[k]||0)+v; });
  const K = Object.keys(g).sort().slice(0, G4==='w' ? 26 : 26); $('n4d').textContent = `${D.due.asof} 公布的未來到期金額，單位：億元。${G4==='w' ? '每根為一週（標示週一日期），列出未來約半年。' : '每根為一個月。'}日期為名目到期日，遇假日順延。此圖不隨資料日期變動。`;
  chart('c4d', {type:'bar', data:{labels:K, datasets:[{label:'到期金額', backgroundColor:css('--s3'), data:K.map(k=>g[k])}]}, options:{scales:{y:{ticks:{color:muted()}}}}}, {focus:'max'});
  const N = D.ncda.filter(r=>r[0]===N4 && r[1]<=day).sort((a,b)=>a[1]<b[1]?-1:1).slice(-36); chart('c4n', {type:'line', data:{labels:N.map(r=>r[1]), datasets:[xy(N, 4, '--s1', tenor(N4))]}, options:{scales:{y:{ticks:{color:muted()}}}}}, {lines:{d:3, unit:'%'}});
  fold('tb4n', [{k:'1',t:'發行日',l:1},{k:'2',t:'發行額',u:'億',f:v=>f2(v,0)},{k:'3',t:'得標額',u:'億',f:v=>f2(v,0)},pct('4','加權平均利率',v=>fN(v,3)),{k:'c',t:'較前次',u:'bp',f:v=>fChg(v,2)}], N.map((r,i)=>({...r, c:i ? toBp(r[4]-N[i-1][4]) : null})), {sort:'1'});
  // Treasury bills: every business day on the axis, so that the distance between auctions is true; a dot for each auction
  seg('seg4t', SEL4, t4); const B = D.tb.filter(r=>r[1]<=day).sort((x,y)=>x[1]<y[1]?-1:1), BT = B.length ? [...new Set(D.days.filter(d=>d>=B[0][1] && d<=day).concat(B.map(r=>r[1])))].sort() : [];
  chart('c4t', {type:'line', data:{labels:BT, datasets:Object.keys(C4).filter(t=>SEL4.has(t)).map(t=>{ const o = Object.fromEntries(B.filter(r=>r[3]===t).map(r=>[r[1], r[5]])); return {label:t+' 天', data:BT.map(d=>o[d]==null ? null : o[d]), borderColor:css(C4[t]), spanGaps:true}; })}, options:{scales:{y:{ticks:{color:muted()}}}}}, {lines:{d:3, unit:'%', head:'天期'}});
  fold('tb4t', [{k:'0',t:'期別',l:1,f:v=>'財'+esc(v)},{k:'1',t:'標售日',l:1},{k:'3',t:'天期',f:v=>v+'天'},{k:'4',t:'金額',u:'億',f:v=>f2(v,0)},pct('5','決標貼現率',v=>fN(v,3)),pct('6','加權平均投標',v=>fN(v,3)),{k:'7',t:'投標倍數',u:'倍',f:v=>fN(v,2)}], D.tb.filter(r=>r[1]<=day && SEL4.has(r[3])).map(r=>({...r})), {sort:'1'});
  seg('seg4r', R4, v=>{ R4 = v; OPEN.delete('tb4r'); t4(); }); const n0 = v=>f2(v,0);
  $('n4r').textContent = R4==='d' ? '取自華南票券每日行情日報，自 2026-11-27 起逐日累積。累積自每月 4 日（提存期首日）起算，含假日。單位：億元。' : '中央銀行每月公布，為提存期（當月 4 日至次月 3 日）的日平均，和每日數字算法不同；全體另含信用合作社與農漁會信用部。單位：億元。';
  if(R4==='d') first('tb4r', [{k:'d',t:'日期',l:1},{k:'a',t:'當日',u:'億',f:n0},{k:'c',t:'本期累積',u:'億',f:n0}], D.days.filter(d=>d<=day && val('res',d)!=null).map(d=>({d, a:val('res',d), c:val('resc',d)})), {sort:'d', empty:'這個日期以前沒有資料'}, 5);
  else first('tb4r', [{k:'0',t:'月份',l:1},{k:'3',t:'全體',u:'億',f:n0,em:1},{k:'1',t:'本國銀行',u:'億',f:n0},{k:'2',t:'外國及大陸銀行',u:'億',f:n0}], D.resm.filter(r=>r[0]>Desk.monthsBack(day,36).slice(0,7) && r[0]<=day.slice(0,7)).map(r=>({...r})), {sort:'0', empty:'這個日期以前沒有資料'}, 5);
}

const L5 = [{k:'x0',t:'隔夜',c:'--c-mkt-o'},{k:'x1',t:'1 週',c:'--s1'},{k:'x2',t:'1 個月',c:'--s2'},{k:'x4',t:'3 個月',c:'--s3'},{k:'x7',t:'6 個月',c:'--s4'},{k:'sofr',t:'SOFR',c:'--muted'}], SEL5 = new Set(['x1','x2','x4','sofr']), H5 = new Set(['30','90','180']), LI = [['10','--muted'],['30','--s1'],['60','--c-iss'],['90','--s2'],['120','--s4'],['150','--c-mkt-o'],['180','--s3']], SELI = new Set(['30','90','180']); let Q5 = 'bond_rp', B5 = new Set(['華票']);
buttons('seg5', L5.map(x=>[x.k,x.t])); buttons('seg5q', ['bond_rp','bond_rs'].map(k=>[k,QN[k]])); buttons('seg5i', LI.map(x=>[x[0],x[0]+'天'])); buttons('seg5h', Object.keys(HU).map(t=>[t,t+'天']));
const depAt = (b,day) => { const x = D.fxd[b], L = x.d.filter(r=>r[0]<=day); return L.length ? L[L.length-1] : null; };
function usdDep(el, day){ table($(el), [{k:'b',t:'銀行',l:1,fx:1}].concat(D.FT.map((t,i)=>({k:'r'+i, t, u:'%', f:v=>fN(v,2)})), {k:'d',t:'最近調整',l:1}), Object.keys(D.fxd).map(b=>{ const r = depAt(b,day), o = {b}; D.FT.forEach((t,i)=>o['r'+i] = r && r[i+1]); o.d = !r ? '沒有資料' : D.fxd[b].d.length>1 ? r[0] : `${r[0]} 起收錄`; return o; }), {noSort:true}); }
function t5(){
  fedRate();
  seg('seg5', SEL5, t5); seg('seg5q', Q5, v=>{ Q5 = v; t5(); }); seg('seg5h', H5, t5); seg('seg5i', SELI, t5); const T = Desk.trendDays(), day = Desk.day(), last = D.days[D.days.length-1];
  trend('c5', L5.filter(x=>SEL5.has(x.k)), T);
  drawer('tb5', '每日數據', T.length, ()=>table($('tb5'), [{k:'d',t:'日期',l:1}].concat(XK.map((k,i)=>({k, t:D.TX[i], g:'TAIFX3', f:v=>fN(v,2)})), {k:'sofr',t:'SOFR',f:v=>fN(v,2)}), T.map(d=>{ const o = {d, sofr:val('sofr',d)}; XK.forEach(k=>o[k] = val(k,d)); return o; }), {sort:'d'}));
  quoteTable('tb5q','n5q','USD',Q5,{rowClass:r=>B5.has(r.h) ? 'sel' : '', onClick:r=>{ if(!B5.has(r.h)) B5.add(r.h); else if(B5.size > 1) B5.delete(r.h); t5(); }}); { const H = H2.filter(h=>B5.has(h)), Q = usdTrend('c5h', Q5, H, H5, T);
    $('h5h').textContent = `${H.join('、')} 美元${QN[Q5]} 牌告走勢（%）`;
    $('n5h').textContent = Q.map(({h,q,L})=>(h==='華票' ? '華票網站提供最近 1 年，之後逐日累積。' : `國票網站只顯示當下牌告，自 ${q ? q.d[0][0] : '–'} 起逐日累積，以抓取日表示。`)+(!L.length ? `${h}在這段期間沒有資料。` : L.length===1 ? `${h}目前只有 1 天，圖上是單一點。` : '')).join('')+(H.length > 1 ? '顏色代表天期，國票以點線表示。' : ''); }
  { const all = D.days.filter(d=>d<=day && val('i90',d)!=null), e = all[all.length-1], K = T.filter(d=>d<=e), old = K.length < 2, I = old ? all.slice(-Math.max(T.length, 2)) : K; // the forward rates come out weeks late: a short range shows the latest stretch there is
    chartNote('c5i', I.length > 1 ? `${old ? `所選區間還沒有資料，改顯示最近一段：${I[0]} 至 ${e}。` : `資料到 ${e}。`}${SELI.has('10') ? '10 天期會把匯率的小誤差放大，每天跳動很大，請勿看單日數字。' : ''}` : '這個日期以前沒有資料。');
  $('c5i').closest('.chartbox').hidden = I.length < 2; if(I.length > 1) trend('c5i', LI.filter(x=>SELI.has(x[0])).map(x=>({k:'i'+x[0], t:x[0]+' 天', c:x[1]})), I); else { const g = $('c5i').closest('.qgrid'); if(g) g.querySelector('.qtab').hidden = true; } }
  const M = D.fxd['兆銀'].d, F = [['活存','--c-mkt-o'],['1月','--s1'],['3月','--s2'],['6月','--s3'],['1年','--s4']]; chart('c5d', {type:'line', data:{labels:T, datasets:F.map(([t,c])=>{ const i = D.FT.indexOf(t)+1; return {label:t, stepped:true, borderColor:css(c), data:T.map(d=>{ let v = null; for(const r of M){ if(r[0]<=d) v = r[i]; else break; } return v; })}; })}, options:{scales:{y:{ticks:{color:muted()}}}}}, {lines:{d:3, unit:'%', head:'存期'}});
}

function t6(){
  const T = Desk.trendDays(), day = Desk.day(); chart('c6', {type:'line', data:{labels:T, datasets:[{label:'美元兌台幣', data:T.map(d=>val('fx',d)), borderColor:css('--s1')}]}, options:{scales:{y:{ticks:{color:muted()}}}}}, {lines:{d:3, unit:'元'}});
  { const G = Desk.groupDays(T).map(g=>({k:g.key, v:g.days.map(d=>val('fv',d)).filter(v=>v!=null)})).filter(g=>g.v.length);
    chart('c6y', {type:'bar', data:{labels:G.map(g=>g.k), datasets:[{label:'成交金額', backgroundColor:css('--s2'), data:G.map(g=>Math.round(g.v.reduce((a,b)=>a+b,0)/g.v.length*100)/100)}]}, options:{scales:{y:{ticks:{color:muted()}}}}}, {short:true}); }
  fold('tb6x', [{k:'d',t:'日期',l:1},{k:'v',t:'收盤匯率',u:'元',f:v=>fN(v,3),em:1},{k:'c',t:'較前日',u:'元',f:v=>fChg(v,3)},{k:'y',t:'成交金額',u:'億美元',f:v=>f2(v)}], T.filter(d=>val('fx',d)!=null).map(d=>{ const i = IX[d], v = val('fx',d), p = i>0 ? S.fx[i-1] : null; return {d, v, c:p==null ? null : v-p, y:val('fv',d)}; }), {sort:'d', empty:'這段期間沒有資料'});
  const f = D.fwd[0], N = ['10','30','60','90','120','150','180'], s = f && val('fx', f[0]); if(f){ $('n6f').textContent = `銀行對顧客報價，${f[0]}（央行每月公布一次，不隨資料日期變動）。換匯點＝買賣中價－當日即期收盤 ${fN(s,3)}。單位：元。`;
    table($('tb6f'), [{k:'t',t:'天期',l:1},{k:'b',t:'買入',f:v=>fN(v,3)},{k:'a',t:'賣出',f:v=>fN(v,3)},{k:'p',t:'換匯點',f:v=>fN(v,3)}], N.map((t,i)=>{ const b = f[1+2*i], a = f[2+2*i], ok = b!=null && a!=null && a-b>=.06 && a-b<=.3; return {t:t+'天', b:ok ? b : null, a:ok ? a : null, p:ok && s!=null ? (a+b)/2-s : null}; }), {noSort:true}); }
  { const Q = inRange(D.fxvol), V = Q.rows.map(r=>({m:r[0], u:r[3], p:r[4], a:r[2]*r[3]/r[1], t:r[1], ta:r[2], s:r[5], w:r[6], f:r[7]})), f1 = v => v==null ? '–' : v.toLocaleString('en-US', {minimumFractionDigits:1, maximumFractionDigits:1});
    chart('c6q', {type:'bar', data:{labels:V.map(r=>r.m), datasets:[{label:'美元兌台幣日均', backgroundColor:css('--s1'), data:V.map(r=>Math.round(r.a*10)/10)}]}, options:{scales:{y:{ticks:{color:muted()}}}}}, {});
    chartNote('c6q', Q.note);
    fold('tb6q', [{k:'m',t:'月份',l:1},{k:'a',t:'美元兌台幣日均',u:'推算',f:f1,em:1},{k:'u',t:'美元兌台幣',u:'全月',f:f1},{k:'p',t:'占比',u:'%',f:f1},{k:'ta',t:'全體日均',f:f1},{k:'t',t:'全體',u:'全月',f:f1},{k:'s',t:'即期',u:'全月',f:f1},{k:'w',t:'換匯',u:'全月',f:f1},{k:'f',t:'遠期',u:'全月',f:f1}], V, {sort:'m', empty:'這段期間沒有資料'}); }
  const F = inRange(D.fini), I = F.rows, B = inRange(D.swap), W = B.rows;
  chart('c6i', {type:'bar', data:{labels:I.map(r=>r[0]), datasets:[{label:'淨匯入', backgroundColor:css('--s1'), data:I.map(r=>r[3])}]}, options:{scales:{y:{ticks:{color:muted()}}}}}, {});
  chartNote('c6i', F.note);
  fold('tb6i', [{k:'0',t:'月份',l:1},{k:'3',t:'淨匯入合計',u:'億美元',f:v=>fChg(v,2),em:1},{k:'1',t:'外資',u:'億美元',f:v=>fChg(v,2)},{k:'2',t:'陸資',u:'億美元',f:v=>fChg(v,2)},{k:'y',t:'今年以來',u:'億美元',f:v=>fChg(v,2)},{k:'4',t:'累計匯入',u:'億美元',f:v=>f2(v)}], I.map(r=>{ const Y = D.fini.filter(x=>x[0].slice(0,4)===r[0].slice(0,4) && x[0]<=r[0]); return {...r, y:Y[0][0].endsWith('-01') ? Y.reduce((s,x)=>s+x[3],0) : null}; }), {sort:'0'});
  const one = (id,i,t,c) => { chart(id, {type:'line', data:{labels:W.map(r=>r[0]), datasets:[xy(W,i,c,t)]}, options:{scales:{y:{ticks:{color:muted()}}}}}, {lines:{d:2, unit:'億美元'}}); chartNote(id, B.note.replace('月資料', '月底餘額')); }; one('c6s',1,'換匯餘額','--s1'); one('c6c',2,'外幣拆款餘額','--s2');
  table($('tb6v'), [{k:'0',t:'季度',l:1,f:v=>esc(v.replace('Q',' 年第 '))+' 季'},{k:'1',t:'淨買匯',u:'億美元',f:v=>fChg(v,2)}], D.interv.slice().reverse().map(r=>({...r})), {noSort:true});
}

const KINDS = {C:{t:'理監事會', c:'--cal-c', look:'solid'}, F:{t:'FOMC', c:'--cal-n', look:'solid'}, N:{t:'存單標售', c:'--cal-a'}, T:{t:'國庫券標售', c:'--cal-b'}, I:{t:'91／182 天存單發行', c:'--cal-e', look:'quiet'}, E:{t:'存單大額到期', c:'--cal-f', look:'quiet'}};
const nextDay = d => { const x = new Date(d+'T00:00:00Z'); x.setUTCDate(x.getUTCDate()+1); return x.toISOString().slice(0,10); };
// FOMC as on the bond site: a meeting held shows its decision and vote (a click opens the statement); the next one shows the likeliest of hike, no change and cut
// against the range in force. The odds are dropped once a meeting has been held since the prices, or when these are over 10 days old
const FED = (()=>{ const F = D.fed; if(!F || !F.m) return null; const t = Desk.todayIso; return new Date(t) - new Date(F.d) > 10*864e5 || D.events.some(e=>e[0]==='F' && !/策略會議/.test(e[4]) && e[1] > F.d && nextDay(e[1]) <= t) ? null : F; })();
const fedOdds = us => { if(!FED || !FED.m[us] || nextDay(us) < Desk.todayIso || Object.keys(FED.m).some(d=>d < us && nextDay(d) >= Desk.todayIso)) return null; const m = FED.m[us], rg = v => `${v.toFixed(2)}%–${(v+.25).toFixed(2)}%`;
  const [t,v] = [['升息',m[2]],['維持',m[1]],['降息',m[0]]].reduce((a,b)=>b[1] > a[1] ? b : a), p = `${t} ${v.toFixed(1)}%`; return {txt:p, tip:`相較目前利率 ${rg(FED.lo)}：${p}；最可能的利率區間 ${rg(m[3])}（${m[4].toFixed(1)}%）`}; };
const fomcEv = (d, n) => { const tw = nextDay(d), doc = (D.fomc||{})[d], strat = /策略會議/.test(n), det = n.replace('策略會議；', ''), t = strat ? 'FOMC 策略會議（不做利率決策）' : 'FOMC 利率決策', odds = doc || strat ? null : fedOdds(d);
  return {d:tw, k:'F', t, plan:!doc && tw >= Desk.todayIso, odds, strat, det, x:doc ? doc[0] : (odds ? odds.txt+'｜' : '')+det, more:doc ? `決議：${doc[0]}；${det}` : det+(odds ? '；'+odds.tip : ''), ...(doc ? {id:'F'+d, doc} : {}),
    tip:[t, doc ? '決議：'+doc[0] : '', det, odds ? odds.tip : '', doc ? '點一下看聯準會政策聲明' : ''].filter(Boolean).join('\n')}; };
const EV = (()=>{ if(!D.events) return []; const now = new Date().toISOString().slice(0,10), out = [];
  for(const [k,d,key,v,n] of D.events){
    if(k==='F') out.push(fomcEv(d, n));
    if(k==='C'){ const doc = (D.cbcdec||{})[d], t = '央行理監事會'; out.push({d, k, t, x:doc ? doc[0] : n, more:doc ? `決議：${doc[0]}；${n}` : n, plan:!doc && d>=now, ...(doc ? {id:'C'+d, doc} : {}), tip:[t, doc ? '決議：'+doc[0] : '', n, doc ? '點一下看決議新聞稿' : ''].filter(Boolean).join('\n')}); }
    if(k==='I') out.push({d, k, t:tenor(key)+'存單發行', plan:d>=now});
    if(k==='T'){ const [no,ten] = key.split('|'), r = D.tb.find(x=>x[0]===no.replace(/-(\d)$/,'-0$1')); out.push({d, k, t:`財${no} 期 ${ten} 天`, v:f2(v,0), u:'億', x:r ? `決標 ${fN(r[5],3)}%` : n, plan:!r}); }
    if(k==='N'){ const is = (n.match(/\d{4}-\d\d-\d\d/)||[])[0], r = D.ncda.find(x=>x[0]===key && x[1]===is); out.push({d, k, t:tenor(key)+'存單', v:f2(v,0), u:'億', x:r ? `得標 ${fN(r[4],3)}%` : n, plan:!r}); } }
  D.tb.forEach(r=>{ if(!out.some(e=>e.k==='T' && e.d===r[1])) out.push({d:r[1], k:'T', t:`財${r[0].replace('-0','-')} 期 ${r[3]} 天`, v:f2(r[4],0), u:'億', x:`決標 ${fN(r[5],3)}%`}); });
  const big = Object.entries(D.due.due).sort((a,b)=>b[1]-a[1]).slice(0,20); big.forEach(([d,v])=>out.push({d, k:'E', t:'存單到期', v:f2(v,0), u:'億', tip:`${D.due.asof} 公布的名目到期日，遇假日順延`})); return out; })();
const closed = d => d>=D.days[0] && d<=D.days[D.days.length-1] && IX[d]==null && new Date(d+'T00:00:00Z').getUTCDay()%6 ? '休市' : '';
const cbcDoc = L => { let h = '', T = []; const flush = () => { if(!T.length) return; const R = T.map(x=>x.split(' ｜ ')), c = {}; R.forEach(x=>c[x.length] = (c[x.length]||0)+1); const n = +Object.keys(c).sort((a,b)=>c[b]-c[a])[0];
    h += '<div class="tw scroll"><table class="cbct"><tbody>'+R.map(x=>{ let g = ''; if(x.length > n){ g = `<tr><td colspan="${n}" class="grp">${esc(x[0])}</td></tr>`; x = x.slice(1); } return g+'<tr>'+x.map((v,i)=>`<td${i && /^[-\d.,*%（）()＋－+]+$/.test(v) ? ' class="num"' : ''}>${esc(v)}</td>`).join('')+'</tr>'; }).join('')+'</tbody></table></div>'; T = []; };
  L.forEach((l,i)=>{ if(l.includes(' ｜ ')) return T.push(l); flush(); if(i < 3) return; h += `<p${(/^[一二三四五六七八九十]+、/.test(l) && l.length <= 40) || /^附(表|件)/.test(l) || l==='中央銀行理監事聯席會議決議' ? ' class="cbch"' : ''}>${esc(l)}</p>`; }); flush(); return h; };
const detail = e => { const F = e.k==='F', L = e.doc[2].split('\\n'), link = `<a class="lnk" href="${esc(e.doc[1])}" target="_blank" rel="noopener">${F ? '聯準會' : '中央銀行'}網站原文</a>｜再點一次行事曆上的該事件即可收合`;
  return `<h3>${F ? `FOMC 貨幣政策聲明（台灣 ${esc(e.d)}）` : `中央銀行理監事聯席會議決議新聞稿（${esc(e.d)}）`}</h3><p class="note">決議：<b>${esc(e.doc[0])}</b>｜${F ? esc(e.det)+'。聲明為聯準會英文原文' : esc(L.slice(0,2).join('　').replace(/https?:\/\/\S*>\s*/g, ''))}｜${link}</p><div class="cbcdoc"${F ? ' lang="en"' : ''}>${F ? L.map(l=>`<p>${esc(l)}</p>`).join('') : cbcDoc(L)}</div>`; };
// the engine writes the title and the short line; the odds go to the "next event" card, the full wording to the 30-day list, which also names the next decisions when they are later than that
const policyText = () => { const t = Desk.todayIso, box = $('calUp'), md = d => `${+d.slice(5,7)}/${+d.slice(8)}`, up = EV.filter(e=>'FC'.includes(e.k) && e.d >= t).sort((a,b)=>a.d<b.d ? -1 : 1), end = ($('calUpNote').textContent.match(/至 (\d{4}-\d\d-\d\d)/)||[])[1];
  const c = $('calNext').querySelector('[data-k="F"] .nt'), f = up.find(e=>e.k==='F'); if(c && f && f.odds) c.textContent = f.odds.txt;
  if(!end || box.querySelector('.later')) return;
  up.filter(e=>e.d <= end).forEach(e=>box.querySelectorAll('.ai').forEach(a=>{ if(a.querySelector('.ak').textContent.startsWith(KINDS[e.k].t) && a.closest('.ad').querySelector('.adh b').textContent===md(e.d)) a.querySelector('.am').textContent = e.more; }));
  const later = ['F','C'].filter(k=>{ const b = $('calKind').querySelector(`[data-v="${k}"]`); return b && b.classList.contains('on') && !up.some(e=>e.k===k && !e.strat && e.d <= end); }).map(k=>up.find(e=>e.k===k && !e.strat)).filter(Boolean).sort((a,b)=>a.d<b.d ? -1 : 1); if(!later.length) return;
  if(box.querySelector(':scope > .note')) box.innerHTML = ''; $('calUpNote').textContent += `另列出下一次${later.map(e=>e.k==='F' ? ' FOMC 會議' : '央行理監事會議').join('與')}。`;
  box.insertAdjacentHTML('beforeend', later.map(e=>`<div class="ad later"><div class="adh"><b>${md(e.d)}</b><span>週${'日一二三四五六'[new Date(e.d+'T00:00:00Z').getUTCDay()]}</span><i>${Math.round((new Date(e.d) - new Date(t))/864e5)} 天後</i></div><div class="adl"><div class="ai" style="--k:var(${KINDS[e.k].c})"><span class="ak">${KINDS[e.k].t}<small>預定</small></span><b>${esc(e.t)}</b><em></em><span class="am">${esc(e.more)}</span></div></div></div>`).join('')); };
new MutationObserver(policyText).observe($('calNext'), {childList:true});
const t7 = () => { noteSet($('n7'), '虛線框為預定事件。點已開完的 FOMC 或理監事會可看聲明或決議全文。', '日期以主辦單位最新公告為準。央行理監事會會後顯示利率、重貼現率、存款準備率與信用管制的決議，決議全文自 2024 年起。存單到期只列金額最大的 20 天，為名目到期日，遇假日順延。FOMC 以台灣日期標示，為美國決議日的次日，約凌晨 2–3 點公布；會後顯示利率決議與票數。'+(FED ? `下一次 FOMC 會議列出升息、維持、降息三者中機率最高的一項，是依 CME FedWatch 公開的計算方法，以 30 天期聯邦資金期貨 ${esc(FED.d)} 收盤價（取自 Yahoo Finance）算出，並非直接引用 FedWatch 數字，可能略有差異；升降息是與目前利率區間相比。` : '')); calendar({kinds:KINDS, events:EV, closed, detail}); };

// ---------- deposits ----------
const FULL = {'004':['臺灣銀行','台銀'],'005':['土地銀行','臺灣土地銀行'],'006':['合作金庫','合作金庫銀行','合庫銀行'],'007':['第一銀行','第一商業銀行'],'008':['華南銀行','華南商業銀行'],'009':['彰化銀行','彰化商業銀行'],'017':['兆豐銀行','兆豐國際商業銀行','兆銀'],'018':['農業金庫','全國農業金庫'],'050':['臺灣企銀','臺灣中小企業銀行'],'701':['中華郵政','郵局'],'822':['中國信託','中國信託商業銀行','中信']};
const MAIN = ['004','017','007','005','006','008','009'], dr = (D.dep||{r:[]}).r, BANKS = [...new Set(dr.map(r=>r[0]))].map(b=>{ const id = b.slice(0,3), n = b.slice(3), f = FULL[id]; return {id, key:b, name:f ? f[0] : n, alias:[n].concat(f||[])}; });
const bankName = Object.fromEntries(BANKS.map(b=>[b.key,b.name])), mo = t => t==='--' ? 0 : t.endsWith('月') ? parseInt(t,10) : t.endsWith('年') ? parseInt(t,10)*12 : parseInt(t,10)/30.4, tName = t => t==='--' ? '活期' : t.replace(/^(\d+)月$/,'$1 個月').replace(/^(\d+)年$/,'$1 年');
const wan = q => { const m = /^(\d+)(億|仟萬|佰萬|仟(\d)佰萬)$/.exec(q); return !m ? 0 : m[2]==='億' ? m[1]*1e4 : m[2]==='仟萬' ? m[1]*1e3 : m[2]==='佰萬' ? m[1]*100 : m[1]*1000+m[3]*100; };
const N3 = v => fN(v,3);
const ask8 = lookup({input:'q8', button:'b8', out:'out8', what:'銀行', example:'請輸入名稱或代號，例如 臺灣銀行、017。', items:()=>BANKS, show:(x,out)=>{
  document.querySelectorAll('#fav8 button').forEach(b=>b.classList.toggle('on', b.dataset.v===x.name)); const R = dr.filter(r=>r[0]===x.key), T = {}, big = R.filter(r=>r[3]!=='一般' && r[1]==='定期存款');
  R.filter(r=>r[3]==='一般').forEach(r=>{ const o = T[r[2]] = T[r[2]] || {t:r[2]}, p = r[1].includes('儲蓄') ? 's' : r[1].startsWith('無實體') ? null : 'g'; if(p){ o[p+'f'] = r[4]; o[p+'v'] = r[5]; } });
  const tiers = [...new Set(big.map(r=>r[3]))].sort((a,b)=>wan(a)-wan(b)), B = {}; big.forEach(r=>{ (B[r[2]] = B[r[2]] || {t:r[2]})['f'+tiers.indexOf(r[3])] = r[4]; });
  const ord = o => Object.values(o).sort((a,b)=>mo(a.t)-mo(b.t));
  out.innerHTML = `<div class="bhead"><b>${esc(x.id)} ${esc(x.name)}</b><span class="bt">台幣牌告｜${esc(D.dep.date)} 讀取</span></div><h3 class="sub-h">一般額度</h3><div class="tw"></div>${tiers.length ? '<h3 class="sub-h">大額定期存款（固定利率）</h3><p class="note">欄名為起存金額。大額利率通常低於一般牌告，實際由銀行議定。</p><div class="tw"></div>' : ''}`;
  const W = out.querySelectorAll('.tw'), c = (k,t,g) => ({k, t, g, u:'%', f:N3}); table(W[0], [{k:'t',t:'存期',l:1,f:tName},c('gf','固定','定期存款'),c('gv','機動','定期存款'),c('sf','固定','定期儲蓄存款'),c('sv','機動','定期儲蓄存款')], ord(T), {noSort:true});
  if(tiers.length) table(W[1], [{k:'t',t:'存期',l:1,f:tName}].concat(tiers.map((q,i)=>c('f'+i, q.replace('佰萬','百萬').replace('仟萬','千萬')))), ord(B), {noSort:true}); }});
$('fav8').innerHTML = MAIN.map(id=>BANKS.find(b=>b.id===id)).filter(Boolean).map(x=>`<button type="button" data-v="${esc(x.name)}">${esc(x.name)}</button>`).join(''); $('fav8').querySelectorAll('button').forEach(b=>b.onclick = ()=>{ $('q8').value = b.dataset.v; ask8(); Desk.syncUrl(); });
$('f8K').innerHTML = [['定期存款','定期存款'],['定期儲蓄存款','定期儲蓄存款'],['活期存款','活期存款'],['活期儲蓄存款','活期儲蓄存款']].map(([v,t])=>`<option value="${v}">${t}</option>`).join('');
const TS = ['1月','2月','3月','6月','9月','1年','13月','2年','3年']; $('f8T').innerHTML = TS.map(t=>`<option value="${t}">${tName(t)}</option>`).join(''); $('f8T').value = '1月';
let R8 = [];
function t8(){
  if($('f8K').value==='定期儲蓄存款' && mo($('f8T').value)<12) $('f8T').value = '1年';   // savings time deposits start at one year
  if($('q8').value.trim()) ask8(); const k = $('f8K').value, dem = k.startsWith('活'), t = dem ? '--' : $('f8T').value, all = $('f8S').value==='all'; $('f8T').disabled = dem;
  $('n8').textContent = `各銀行向央行申報的牌告利率，${D.dep.date} 讀取。單位：年息 %。牌告利率沒有 1 週的存期，1 週資金請看「台幣利率」的 1 週拆款。`;
  R8 = dr.filter(r=>r[1]===k && r[2]===t && r[3]==='一般' && (all || MAIN.includes(r[0].slice(0,3)))).map(r=>{ const big = dr.filter(q=>q[0]===r[0] && q[1]===k && q[2]===t && q[3]!=='一般').sort((a,b)=>wan(a[3])-wan(b[3]))[0]; return {id:r[0].slice(0,3), b:bankName[r[0]], f:r[4], v:r[5], q:big ? big[3].replace('佰萬','百萬').replace('仟萬','千萬') : '–', bf:big ? big[4]==null ? big[5] : big[4] : null}; });
  $('n8r').textContent = `${k}${dem ? '' : '，'+tName(t)}，一般額度，共 ${R8.length} 家。${dem ? '' : '大額為該行最低一級的大額利率。'}點選任一列可查看該銀行全部存期。`;
  table($('tb8r'), [{k:'id',t:'代號',l:1},{k:'b',t:'銀行',l:1,fx:1}].concat(dem ? [] : [pct('f','固定利率',N3)], [pct('v','機動利率',N3)], dem ? [] : [{k:'q',t:'大額門檻',l:1,sv:r=>wan(r.q.replace('百萬','佰萬').replace('千萬','仟萬'))},pct('bf','大額利率',N3)]), R8, {sort:dem ? 'v' : 'f', onClick:r=>{ $('q8').value = r.b; ask8(); Desk.syncUrl(); $('q8').scrollIntoView({block:'center'}); }, empty:'沒有銀行公告這個存期'});
  usdDep('tb8u', '9999');
}
['f8K','f8T','f8S'].forEach(i=>$(i).onchange = ()=>{ t8(); Desk.syncUrl(); });
$('b8c').onclick = ()=>csv(`臺幣美元資金分析_銀行存款_${D.dep.date}.csv`, ['代號','銀行','固定利率(%)','機動利率(%)','大額門檻','大額利率(%)'], R8.map(r=>[r.id,r.b,r.f,r.v,r.q,r.bf]));

const SRC = [['隔夜拆款利率','on','中央銀行','https://www.cbc.gov.tw/tw/lp-641-1.html','每日'],['1–3 週拆款利率','call','中央銀行統計資料庫','https://cpx.cbc.gov.tw/','每月'],['貨幣市場月平均利率','mm','中央銀行統計資料庫','https://cpx.cbc.gov.tw/','每月'],['TAIBIR 01、02','taibir2','集保結算所','https://www.tdcc.com.tw/portal/zh/tcWeb/tc_05sat_main03_8','每日'],['兆票 TAIBIR 報價','mbills','集保結算所','https://www.tdcc.com.tw/portal/zh/tcWeb/tc_05sat_main03_3','每日'],['國庫券附條件成交','tbrp','集保結算所','https://www.tdcc.com.tw/portal/zh/tcWeb/tc_05sat_tb_issue','每日'],
  ['存單餘額、發行與到期','omo','中央銀行','https://www.cbc.gov.tw/tw/lp-1173-1.html','每日'],['存單標售結果','ncda','中央銀行','https://www.cbc.gov.tw/tw/cp-1008-162772-42520-1.html','每月'],['存單申購利率','cdrate','中央銀行','https://www.cbc.gov.tw/tw/cp-1008-149599-d8e36-1.html','不定期'],['政策利率','policy','中央銀行','https://www.cbc.gov.tw/tw/lp-640-1.html','不定期'],['國庫券標售結果','tb','中央銀行','https://www.cbc.gov.tw/tw/lp-302-1.html','不定期'],['銀行超額準備（每日）','reserve','華南票券行情日報','https://www.cbf.com.tw/','每日'],['金融機構超額準備（每月）','cbcres','中央銀行','https://data.gov.tw/dataset/16900','每月'],
  ['同業牌告：華票','q華票','華南票券','https://www.cbf.com.tw/','每日'],['同業牌告：國票','q國票','國際票券','https://www.ibfc.com.tw/','每日'],['同業牌告：兆銀','q兆銀','兆豐銀行','https://www.megabank.com.tw/','每日'],['同業牌告：土銀','q土銀','土地銀行','https://rate.landbank.com.tw/','每日'],
  ['TAIFX3','taifx','彰化銀行、農業金庫','https://www.agribank.com.tw/Taifx?itemid=1&mid=324','每日'],['SOFR','sofr','紐約聯邦準備銀行','https://www.newyorkfed.org/markets/reference-rates/sofr','每日'],['美元存款：兆銀','f兆銀','兆豐銀行','https://www.megabank.com.tw/','每日'],['美元存款：土銀','f土銀','土地銀行','https://rate.landbank.com.tw/','每日'],['美元存款：農業金庫','f農業金庫','農業金庫','https://www.agribank.com.tw/','每日'],
  ['美元兌台幣收盤匯率','fx','中央銀行','https://www.cbc.gov.tw/tw/lp-645-1.html','每日'],['遠期匯率','fwd','中央銀行統計資料庫','https://cpx.cbc.gov.tw/','每月'],['美元兌台幣每日成交金額','fxday','台北外匯市場發展基金會','https://www.tpefx.com.tw/web/service/service.jsp','每日'],['外匯交易量','fxvol','中央銀行','https://www.cbc.gov.tw/tw/lp-302-1.html','每月'],['外資資金進出','fini','金融監督管理委員會','https://www.fsc.gov.tw/ch/home.jsp?id=96&parentpath=0,2','每月'],['換匯與外幣拆款餘額','swapbal','中央銀行','https://www.cbc.gov.tw/tw/lp-4197-1.html','每月'],['央行買賣外匯淨額','interv','中央銀行','https://www.cbc.gov.tw/tw/lp-6305-1.html','每季'],['台幣存款牌告','dep','中央銀行金融機構牌告利率','https://cpx.cbc.gov.tw/BIRWEB/','每日'],['郵政儲金利率','post','中央銀行統計資料庫','https://cpx.cbc.gov.tw/','每月'],['聯準會歷次升降息','fedrate','美國聯準會','https://www.federalreserve.gov/monetarypolicy/openmarket.htm','每次調整'],['行事曆','events','中央銀行、財政部、美國聯準會','https://www.cbc.gov.tw/tw/lp-1174-1.html','每季'],['FOMC 決議與聲明','fomc','美國聯準會','https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm','每次會議'],['理監事會決議','cbcdec','中央銀行','https://www.cbc.gov.tw/tw/lp-302-1.html','每季'],['FOMC 升降息機率','fed','臺幣債券分析計算（Yahoo Finance 期貨收盤價）','https://finance.yahoo.com/','不定期']];
$('to8').onclick = e => { e.preventDefault(); Desk.go('t8'); $('tb8u').closest('.card').scrollIntoView({block:'start'}); };
// notes: the arrow is drawn, not typed
const tidy = () => document.querySelectorAll('.nmore').forEach(b=>{ if(/[▸▴]/.test(b.textContent)) b.textContent = b.textContent.replace(/\s*[▸▴]/,''); });
new MutationObserver(tidy).observe($('maincol'), {childList:true, subtree:true}); tidy();
$('meta').onclick = () => $('meta').classList.toggle('all');   // one line on a phone, all of it on a tap
function t9(){
  table($('tb9'), [{k:'n',t:'資料',l:1,fx:1},{k:'s',t:'來源',l:1,f:(v,r)=>`<a style="color:var(--accent)" href="${esc(r.u)}" target="_blank" rel="noopener">${esc(v)}</a>`},{k:'q',t:'公布頻率',l:1},{k:'a',t:'資料起',l:1},{k:'b',t:'資料到',l:1},{k:'c',t:'筆數',u:'期',f:fI},{k:'o',t:'最近成功更新',l:1},{k:'e',t:'狀態',l:1,f:v=>v ? '<span class="up">更新失敗，沿用舊資料</span>' : '正常'}], SRC.map(([n,k,s,u,q])=>{ const x = D.src[k] || {c:['–','–',0]}, z = v => /^\d{8}$/.test(v) ? `${v.slice(0,4)}-${v.slice(4,6)}-${v.slice(6)}` : String(v||'–').replace('M','-'); return {n, s, u, q, a:z(x.c[0]), b:z(x.c[1]), c:x.c[2], o:x.ok||'–', e:x.e}; }), {noSort:true});
  table($('tb9x'), [{k:'0',t:'資料',l:1,fx:1},{k:'1',t:'原因',l:1},{k:'2',t:'替代參考',l:1}], [['票券、公司債 RP 每日成交利率','沒有可引用的公開每日資料；櫃買中心網站條款要求先取得同意','TAIBIR 02、同業 RP 牌告、公債附條件月平均'],['美元兌台幣上午 11 點定盤匯率','沒有找到可引用的公開每日資料','台北外匯下午收盤匯率'],['外資每日匯出入金額','主管機關只按月公布','每月淨匯入'],['外資買賣超（上市）','證交所網站條款要求先取得同意','每月淨匯入'],['TAIBOR','銀行公會條款要求先取得同意','隔夜拆款、TAIBIR'],['臺灣銀行、第一銀行網站牌告','網站不允許程式讀取','台幣改用央行彙整的牌告；美元改列兆銀、土銀、農業金庫'],['1 週定期存款','各銀行向央行申報的牌告沒有 1 週存期','1 週拆款；美元有 1 週定存牌告'],['美元拆款成交利率','台北外匯經紀公司未公開','TAIFX3 定盤利率'],['兆銀美元票券、債券 RP 牌告','該行美元票券報價停在 2024-12-20；美元債券 RP 欄位每天換日期，數字卻與這組舊報價完全相同','華票、國票的美元牌告']].map(r=>({...r})), {noSort:true});
  $('txt9').innerHTML = `<p class="note">牌告利率為各機構公告的參考價，實際交易以議定為準。本站數字僅供參考，不構成投資建議。遠期匯率原始檔有 ${fI(D.fwbad)} 組數字明顯有誤（例如 30.99 記為 3.99），計算換匯隱含利率時已剔除，未自行修補。農業金庫最新一日的 TAIFX3 若與前一日完全相同，可能尚未更新，先不採用。</p><p class="note">The SOFR data is subject to the Terms of Use posted at newyorkfed.org. The New York Fed is not responsible for publication of the SOFR data by 臺幣美元資金分析, does not sanction or endorse any particular republication, and has no liability for your use.</p>`;
}

// source of each figure in the strip: [short name shown, full wording on hover]
const RS = {on:['央行','隔夜拆款加權平均利率，中央銀行公布'], s30:['TAIBIR','TAIBIR 02 30 天定盤利率，集保結算所公布'], bal:['央行','央行存單未到期餘額，中央銀行公布'], fx:['央行','台北外匯經紀公司收盤匯率，中央銀行公布'], x2:['TAIFX3','TAIFX3 1 個月定盤利率（台北美元拆款），取自彰化銀行、農業金庫']};
const rib = (t, k, d, day) => { const a = at(k, day); return a && {t, s:`${RS[k][0]}\n${md(a.d)}`, y:fN(a.v, d), title:`${RS[k][1]}，${a.d}`, a}; };
Desk.start({name:'臺幣美元資金分析', key:'fund', updated:D.updated, days:D.days, dayWord:'營業日', range0:'3', src:{all:'中央銀行、集保結算所等，見「資料來源」', t3:'集保結算所、中央銀行、各票券商牌告', t4:'中央銀行', t5:'彰化銀行、農業金庫、紐約聯準銀行等', t6:'中央銀行、台北外匯市場發展基金會、金管會', t7:'中央銀行、財政部、美國聯準會', t8:'中央銀行牌告利率查詢、各銀行網站'},
  byRange:['t1','t2','t3','t4','t5','t6'], toc:['t2','t3','t4','t5','t6'], ask:{t8:{q:'q8', k:'f8K', t:'f8T', s:'f8S'}}, pages:{t1, t2, t3, t4, t5, t6, t7, t8, t9},
  glossary:{'TAIBIR':'台灣短期票券指標利率。01 是初級市場（發行），02 是次級市場（買賣），由集保結算所依票券商報價計算。','TAIFX3':'台北外幣拆款定盤利率，境內銀行間美元拆款的參考利率。','牌告':'金融機構公告的參考利率，不是成交價。','RP':'附買回：賣出債票券並約定日後買回，等於以債票券為擔保借入資金。'}, headTips:{'牌告利率':'牌告'},
  ribbon:day=>[['隔夜拆款','on',4],['票券 30 天','s30',4],['存單餘額','bal',0],['美元/台幣','fx',3],['美元 1 個月','x2',4]].map(([t,k,d])=>{ const r = rib(t,k,d,day); if(!r) return null; const c = r.a.p==null ? null : r.a.v-r.a.p, o = {t, s:r.s, y:k==='bal' ? f2(r.a.v,0) : r.y, title:r.title}; return k==='bal' ? {...o, ch:c, d:0, unit:'億'} : k==='fx' ? {...o, ch:c, d:3, unit:'元'} : {...o, ch:c==null ? null : toBp(c)}; }).filter(Boolean),
  search:(q,score)=>[['銀行存款', BANKS.map(x=>({b:x.id, t:x.name, x:'台幣牌告', s:Math.max(score(q, x.id, x.name), ...x.alias.map(a=>score(q, x.id, a))), go:()=>{ $('q8').value = x.name; Desk.go('t8'); }})).filter(x=>x.s).sort((a,b)=>b.s-a.s).slice(0,6)]]});
})();
