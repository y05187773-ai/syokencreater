// 教科担任：担当教科の所見パターンをつくる
// shoken.html の関数（$, esc, len, autoFix, checkText, nierItems など）を使うので、その後に読み込む。
// パターンは学年・時期・教科ごとに、このブラウザの中だけに保存する。
(() => {
  'use strict';
  const KS = ['知','思','態'];
  const K_NAME = {'知':'知識・技能','思':'思考・判断・表現','態':'主体的に学習に取り組む態度'};
  const MARKS = [...'アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホ'];
  let activeId = null;    // 開いている（書き換え中の）パターン
  let curSubj = '', copiedId = null, started = false;
  let look = {'知':'','思':'','態':''};   // その児童の評価
  let view = 'subj';      // いまの画面：subj 教科 → look 評価 → use 文、list パターンの一覧、add 1文ずつ選んで足す
  let undo = [], typing = null;   // 元に戻す用の控え（教科を変えると空にする）

  const subj = () => curSubj;
  const keyOf = () => `${S().grade}|${S().term}|${subj()}`;
  const store = () => { DB.kyouka ??= {subj:'', sets:{}}; DB.kyouka.units ??= {}; return DB.kyouka; };
  const pats = () => (store().sets[keyOf()] ??= []);
  const active = () => pats().find(p=>p.id===activeId);
  const markOf = p => { const i = pats().indexOf(p); return MARKS[i] || String(i+1); };
  const oneLine = t => t.trim().replace(/[\r\n\t]+/g,'');
  const condText = p => KS.filter(k=>p.c[k]).map(k=>k+p.c[k]).join('・');
  const noA = (g=S().grade) => g===1 && S().term==='前期';   // 1年前期はAをつけない
  // 書き出し：教科名だけ／教科の領域（「国語科の読むことの学習では、」）／単元名。学年・時期・教科ごとに覚える
  const head = () => { const h = (store().heads ??= {})[keyOf()] ??= {}; if(!h.mode) h.mode = (store().units[keyOf()]||'').trim() ? 'unit' : 'subj'; return h; };
  function areas(){
    const list = (C.subjects[subj()]||{})[currKey(subj(), S().grade)] || [];
    return [...new Set(list.map(a=>areaLabel(shortName(a.name))))].filter(Boolean);
  }
  // area を渡すと、「領域」の書き出しのときにその領域名を使う（領域にない名前なら教科名だけ）
  const prefix = area => prefixOf(head().mode, area);
  function prefixOf(mode, area){
    const u = $('#kUnit').value.trim().replace(/^「|」$/g,''), a = area===undefined ? head().area||'' : areas().includes(area) ? area : '';
    const id = mode==='area' ? 'subjArea' : mode==='unit' ? 'subjUnit' : 'subj';
    return autoFix(PREFIXES.find(p=>p.id===id).f(subj(), u, a)).text;
  }
  function renderHead(){
    const h = head(), ks = subjKa(subj()), as = areas();
    if(h.mode==='area' && !as.includes(h.area)) h.area = as[0] || '';
    $('#kHead').innerHTML = [['subj',`${ks}では、`],['area',`${ks}の〈領域〉の学習では、`],['unit',`${ks}の「単元名」の学習では、`]]
      .map(([m,t])=>`<button type="button" data-m="${m}" aria-pressed="${h.mode===m}" ${m==='area' && !as.length ? 'disabled' : ''}>${esc(t)}</button>`).join('');
    $('#kHead').querySelectorAll('button').forEach(b=>b.onclick=()=>{ h.mode = b.dataset.m; saveDB(); renderHead(); showUnit(); renderItems(); $(`#kHead [data-m="${h.mode}"]`).focus(); if(h.mode==='unit') $('#kUnit').focus(); });
    $('#kArea').classList.toggle('hidden', h.mode!=='area');
    $('#kArea').innerHTML = as.map((a,i)=>`<button type="button" data-i="${i}" aria-pressed="${a===h.area}">${esc(a)}</button>`).join('');
    $('#kArea').querySelectorAll('button').forEach(b=>b.onclick=()=>{ h.area = as[+b.dataset.i]; saveDB(); renderHead(); showUnit(); renderItems(); $(`#kArea [data-i="${b.dataset.i}"]`).focus(); });
    $('#kUnitRow').classList.toggle('hidden', h.mode!=='unit');
    $('#kHeadNow').textContent = `書き出し：${prefix()}　文のもとも変えられます`;
  }

  /* ---------------- 元に戻す ---------------- */
  // others=いっしょに書き換える、ほかの学年のパターンの鍵
  function keep(label, others=[]){ undo.push({label, list:JSON.stringify(pats()), activeId, others:others.map(k=>[k, JSON.stringify(store().sets[k]||[])])}); if(undo.length>30) undo.shift(); typing = null; }
  function showUndo(){ const u = undo.at(-1), b = $('#kUndo'); b.disabled = !u; b.title = u ? `「${u.label}」の前に戻します` : ''; }

  /* ---------------- パターンをつくる ---------------- */
  // area=その文の領域（書き出しを領域名に替えるときに使う）
  function addPat(c, text, area, list=pats()){
    const p = {id:'p'+Date.now().toString(36)+Math.random().toString(36).slice(2,6), c:{'知':'','思':'','態':'',...c}, text, ...(area ? {area} : {})};
    list.push(p); return p;
  }
  const missing = () => (noA() ? ['B','C'] : ['A','B','C']).flatMap(v=>KS.map(k=>[k,v]))
    .filter(([k,v])=>!pats().some(p=>KS.every(x=>(p.c[x]||'')===(x===k?v:''))));
  function starter(){
    const T = P.tantou[subj()], want = missing(); if(!want.length) return;
    keep('基本のパターンをつくる');
    for(const [k,v] of want) addPat({[k]:v}, autoFix(prefix()+T[k]['ABC'.indexOf(v)]).text);
    activeId = null; saveDB(); go('list'); toast(`${want.length}個のパターンをつくりました`);
  }
  // 書き出し（「算数科では、」「算数科の「わり算」の学習では、」）だけを、今の単元名のものに替える
  function rePrefix(t, area){
    const n = [subjKa(subj()), subj()].join('|');
    return t.replace(new RegExp(`^(?:${n})(?:の「[^」]*」の学習|の[^、。「」]{1,24}の学習)?では、`), ()=>prefix(area));
  }
  const stale = () => pats().filter(p=>rePrefix(p.text, p.area)!==p.text);
  function showUnit(){ const n = stale().length; $('#kUnitAll').classList.toggle('hidden', !n); $('#kUnitAll').textContent = `今ある${n}個のパターンの書き出しにも反映する`; }

  function open(id, focus=true){
    activeId = id; typing = null; view = 'list'; render(); renderItems();
    const el = $('#kPats .pat.on'); if(!el) return;
    el.scrollIntoView({block:'nearest'}); if(focus) el.querySelector('textarea').focus({preventScroll:true});
  }

  function card(p){
    const on = p.id===activeId, m = markOf(p), i = pats().indexOf(p);
    const copy = `<button type="button" class="btn primary" data-a="copy" aria-label="パターン${m}をコピー">コピー</button>`;
    if(!on) return `<div class="pat${p.id===copiedId?' copied':''}" data-p="${p.id}"><span class="mark">${m}</span>
      <button type="button" class="pat-t" data-a="open" title="押すと書き換えられます"><span class="pat-c">${KS.filter(k=>p.c[k]).map(k=>`<b>${k} ${p.c[k]}</b>`).join('')}<span class="cnt"></span><span class="pat-w"></span></span><span class="pat-x">${esc(p.text) || '（まだ文がありません）'}</span></button>${copy}</div>`;
    return `<div class="pat on" data-p="${p.id}"><div class="pat-h"><span class="mark">${m}</span><b>パターン${m}を書き換え中</b><span class="sp"></span><button type="button" class="btn sm" data-a="close">閉じる</button></div>
      <div class="pat-g">${KS.map(k=>`<div role="group" aria-label="${K_NAME[k]}の評価"><span title="${K_NAME[k]}">${k}</span>${['A','B','C'].map(v=>`<button type="button" data-k="${k}" data-v="${v}" aria-pressed="${p.c[k]===v}">${v}</button>`).join('')}</div>`).join('')}</div>
      <textarea aria-label="パターン${m}の文" placeholder="このパターンの所見を書く">${esc(p.text)}</textarea>
      <div class="ends" role="group" aria-label="文末"></div>
      <div class="pat-f"><span class="cnt"></span><span class="sp"></span>
        <button type="button" class="btn sm quiet" data-a="up" ${i?'':'disabled'}>↑ 上へ</button><button type="button" class="btn sm quiet" data-a="down" ${i<pats().length-1?'':'disabled'}>↓ 下へ</button>
        <button type="button" class="btn sm quiet" data-a="dup">複製</button><button type="button" class="btn sm quiet" data-a="more">文を足す</button><button type="button" class="btn sm quiet danger" data-a="del">削除</button>${copy}</div>
      <ul class="issues"></ul></div>`;
  }
  // パターンの評価（空でないもの）が、選んだ評価とすべて同じなら使える。評価の多く合うものを先に
  const looking = () => KS.some(x=>look[x]);
  const lookText = () => KS.filter(x=>look[x]).map(x=>x+look[x]).join('・');
  const fits = p => p.text.trim() && KS.some(x=>p.c[x]) ? KS.every(x=>!p.c[x] || p.c[x]===look[x]) : false;
  const score = p => KS.filter(x=>p.c[x]).length;
  const redPen = p => checkText(p.text,'free').filter(x=>x.lv!=='info' || x.fix).length;

  /* ---------------- 画面の切り替え ---------------- */
  const STEPS = [['subj','教科'],['look','評価'],['use','文']];
  function go(v){ view = v==='use' && !looking() ? 'look' : v; render(); renderItems(); window.scrollTo({top:0}); $('#kQ').focus({preventScroll:true}); }
  function renderView(ps){
    const at = STEPS.findIndex(([v])=>v===view), p = active();
    $('#kNav').innerHTML = at>=0
      ? `<ol class="bk-steps">${stepNav(STEPS.map(([,t],i)=>i===0 && at>0 ? `教科：${esc(subj())}` : t), at, [at>0, looking(), copiedId], 'data-k')}</ol>`
      : `<div class="bk-top"><button type="button" class="btn" id="kBack">← もどる</button><b>${S().grade}年　${esc(subj())}　パターン${ps.length}個</b></div>`;
    $('#kNav').querySelectorAll('[data-k]').forEach(b=>b.onclick=()=>go(STEPS[+b.dataset.k][0]));
    const back = $('#kBack'); if(back) back.onclick = ()=>go(view==='add' ? 'list' : 'look');
    $('#kQ').textContent = view==='subj' ? 'どの教科ですか？' : view==='look' ? (ps.length ? 'この児童の評価は？' : 'まず、パターンをつくります')
      : view==='use' ? (ps.some(fits) ? '押すとコピーします' : `${lookText()} に合う文がありません`) : view==='list' ? 'パターンの一覧' : p ? `「${markOf(p)}」に足す文を選びます` : '足す文を選びます';
    document.querySelectorAll('#kWork [data-kv]').forEach(el=>el.classList.toggle('hidden', el.dataset.kv!==view));
  }
  function renderSubj(){
    const chosen = curSubj && store().subj===curSubj;
    $('#kSubj').innerHTML = subjectsFor(S().grade).map(s=>{ const n = (store().sets[`${S().grade}|${S().term}|${s}`]||[]).length;
      return `<button type="button" class="bk-c" data-s="${s}" aria-pressed="${!!chosen && s===curSubj}">${s}${n ? `<small>パターン${n}個</small>` : ''}</button>`; }).join('');
    $('#kSubj').querySelectorAll('button').forEach(b=>b.onclick=()=>{ curSubj = store().subj = b.dataset.s; saveDB(); onContext(); go('look'); });
  }
  function renderLook(ps){
    $('#kLookPick').innerHTML = ps.length ? KS.map(x=>`<div class="gr" role="group" aria-label="${K_NAME[x]}"><span>${K_NAME[x]}</span>${['A','B','C'].map(v=>`<button type="button" class="bk-c" data-k="${x}" data-v="${v}" aria-pressed="${look[x]===v}" ${v==='A' && noA() ? 'disabled' : ''}>${v}</button>`).join('')}</div>`).join('')
      : '<p class="lead">単元を選ぶと、知・思・態のA・B・Cの文が一度にできます。</p>';
    $('#kLookPick').querySelectorAll('[data-k]').forEach(b=>b.onclick=()=>{ const {k:x,v} = b.dataset; look[x] = look[x]===v ? '' : v; copiedId = null; render(); $(`#kLookPick [data-k="${x}"][data-v="${v}"]`).focus(); });
    $('#kLookGoRow').classList.toggle('hidden', !ps.length); $('#kLookGo').disabled = !looking();
    $('#kWork [data-kv=look] [data-bulk]').classList.toggle('primary', !ps.length);
    $('#kListOpen').textContent = ps.length ? `パターンを見る・直す（${ps.length}個）` : 'ほかのつくり方';
  }
  function renderUse(ps){
    const hit = looking() ? ps.filter(fits).sort((a,b)=>score(b)-score(a)) : [];
    $('#kUse').innerHTML = hit.map(p=>{ const w = redPen(p); return `<div class="bk-i k-use" data-p="${p.id}"><button type="button" class="bk-c" data-a="copy" aria-pressed="${p.id===copiedId}"><small>${esc(condText(p))}　${len(p.text.trim())}字${p.id===copiedId ? '　コピーしました' : ''}${w ? `<span class="pat-w">赤ペン ${w}</span>` : ''}</small>${esc(p.text)}</button><button type="button" class="btn sm" data-a="edit" aria-label="パターン${markOf(p)}を直す">直す</button></div>`; }).join('')
      || (looking() ? '<div class="actions"><button type="button" class="btn primary" id="kLookNew">この評価のパターンを自分で書く</button><button type="button" class="btn" id="kUseBulk">まとめてつくる</button></div>' : '');
    $('#kUse').querySelectorAll('[data-p]').forEach(el=>{ const p = ps.find(x=>x.id===el.dataset.p);
      el.querySelector('[data-a=copy]').onclick = async ()=>{ await copyText(oneLine(p.text)); copiedId = p.id; toast(S().term==='学年末' ? `コピーしました。Excel の${EXCEL.COL[subj()]}列へ` : 'コピーしました'); render(); $(`#kUse [data-p="${p.id}"] [data-a=copy]`)?.focus({preventScroll:true}); };
      el.querySelector('[data-a=edit]').onclick = ()=>open(p.id); });
    const nb = $('#kLookNew'); if(nb) nb.onclick = ()=>{ keep('パターンの追加'); const q = addPat({...look}, prefix()); saveDB(); open(q.id); toast(`${lookText()} のパターンをつくりました。文を書き足してください`); };
    const ub = $('#kUseBulk'); if(ub) ub.onclick = bulkOpen;
    $('#kNext').classList.toggle('primary', !!copiedId);
  }
  function render(){
    const ps = pats(), n = missing().length;
    renderView(ps); renderSubj(); renderLook(ps); renderUse(ps);
    $('#kStart').disabled = !n; $('#kStart').textContent = !ps.length ? '基本のパターンをつくる' : n ? `足りない基本のパターンを足す（${n}個）` : '基本のパターンはそろっています';
    $('#kCopyAll').disabled = !ps.length;
    $('#kExcel').textContent = S().term==='学年末' && ps.some(fits) ? `成績所見入力の Excel の「${EXCEL.SHEET}」${EXCEL.COL[subj()]}列（${subj()}）に、そのまま貼れます。` : '';
    const none = ps.length ? KS.flatMap(x=>(noA() ? ['B','C'] : ['A','B','C']).filter(v=>!ps.some(p=>p.c[x]===v)).map(v=>x+v)) : [];
    $('#kNone').textContent = none.length ? `まだ文がない評価：${none.join('・')}` : '';
    $('#kPats').innerHTML = ps.length ? ps.map(card).join('') : '<div class="empty">まだパターンがありません。「まとめてつくる」を押すと、ここに並びます。</div>';
    $('#kPats').querySelectorAll('.pat').forEach(el=>bind(el, ps.find(x=>x.id===el.dataset.p)));
    showUndo(); showUnit();
  }
  function bind(el, p){
    const ps = pats(), on = (a,f) => { const b = el.querySelector(`[data-a=${a}]`); if(b) b.onclick = f; }, ta = el.querySelector('textarea');
    check(el, p);
    on('open', ()=>open(p.id));
    on('close', ()=>{ activeId = null; render(); renderItems(); $(`#kPats [data-p="${p.id}"] [data-a=open]`)?.focus({preventScroll:true}); });
    on('copy', async ()=>{
      const t = oneLine(p.text); if(!t) return toast('文がまだありません');
      await copyText(t); toast(`パターン「${markOf(p)}」をコピーしました`); copiedId = p.id;
      $('#kPats').querySelectorAll('.pat').forEach(x=>x.classList.toggle('copied', x.dataset.p===p.id));
    });
    const move = d => ()=>{ keep('並べ替え'); const i = ps.indexOf(p); [ps[i+d],ps[i]] = [ps[i],ps[i+d]]; saveDB(); open(p.id, false); };
    on('more', ()=>go('add'));
    on('up', move(-1)); on('down', move(1));
    on('dup', ()=>{ keep('複製'); const q = addPat({...p.c}, p.text, p.area); ps.splice(ps.indexOf(p)+1, 0, ps.pop()); saveDB(); open(q.id); toast(`「${markOf(q)}」に複製しました`); });
    on('del', ()=>{ const m = markOf(p); keep('削除'); ps.splice(ps.indexOf(p),1); activeId = null; saveDB(); render(); renderItems(); toast(`「${m}」を削除しました。「元に戻す」で戻せます`); });
    if(!ta) return;
    autosize(ta);
    ta.oninput = ()=>{ if(typing!==p.id){ keep('文の書き換え'); typing = p.id; showUndo(); } p.text = ta.value; autosize(ta); check(el,p); showUnit(); saveDB(); };
    el.querySelectorAll('.pat-g button').forEach(b=>b.onclick=()=>{
      const {k,v} = b.dataset; keep('評価の変更'); p.c[k] = p.c[k]===v ? '' : v; saveDB(); render(); $(`#kPats .pat.on [data-k="${k}"][data-v="${v}"]`).focus({preventScroll:true});
    });
  }
  // 字数と赤ペン。閉じているパターンは、直すところの数だけを示す
  function check(el,p){
    const n = len(p.text.trim()), c = el.querySelector('.cnt'), ul = el.querySelector('.issues'), list = checkText(p.text,'free');
    c.textContent = n+'字'; c.classList.toggle('long', n>60);
    if(!ul){ const w = redPen(p); el.querySelector('.pat-w').textContent = w ? `赤ペン ${w}` : ''; return; }
    const now = endingChoices(p.text, KS.some(k=>p.c[k]==='C')), eb = el.querySelector('.ends');
    eb.innerHTML = now.length>1 || (now.length && now[0].text!==p.text.trimEnd()) ? '<b>文末</b>'+now.map((x,i)=>`<button type="button" data-i="${i}" aria-pressed="${x.text===p.text.trimEnd()}">${esc(x.label)}</button>`).join('') : '';
    eb.querySelectorAll('button').forEach(b=>b.onclick=()=>{ keep('文末の変更'); p.text = now[+b.dataset.i].text; saveDB(); render(); $(`#kPats .pat.on .ends [data-i="${b.dataset.i}"]`)?.focus({preventScroll:true}); });
    ul.innerHTML = list.map((x,i)=>`<li class="issue ${x.lv}"><span class="lv">${{error:'要修正',warn:'注意',info:'確認'}[x.lv]}</span><div class="body">${x.msg}${x.sub?`<div class="sub">${x.sub}</div>`:''}</div>${x.fix?`<button type="button" class="btn sm" data-fix="${i}">直す</button>`:''}</li>`).join('');
    ul.querySelectorAll('[data-fix]').forEach(b=>b.onclick=()=>{ keep('赤ペンの修正'); p.text = list[+b.dataset.fix].fix(p.text); saveDB(); render(); });
  }
  /* ---------------- 評価規準をボタンで選ぶ ---------------- */
  // 元の資料に区分がない（または区分が正しく取れていない）教科は、並び順で区切る：[始まりの番号, 名前]
  const RANGES = {
    '生活12': [[0,'学校'],[16,'家庭'],[32,'地域'],[47,'公共物・公共施設'],[62,'自然・季節・行事'],[76,'遊び'],[92,'動物・植物'],[107,'伝え合い'],[120,'自分の成長']],
    '体育12': [[0,'体つくりの運動遊び'],[5,'器械・器具の運動遊び'],[12,'走・跳の運動遊び'],[16,'水遊び'],[20,'ゲーム'],[25,'表現リズム遊び']],
    '体育34': [[0,'体つくり運動'],[5,'器械運動'],[11,'走・跳の運動'],[18,'水泳運動'],[22,'ゲーム'],[28,'表現運動'],[33,'保健：健康な生活'],[38,'保健：体の発育・発達']],
    '体育56': [[0,'体つくり運動'],[5,'器械運動'],[11,'陸上運動'],[18,'水泳運動'],[23,'ボール運動'],[29,'表現運動'],[34,'保健：心の健康'],[39,'保健：けがの防止'],[43,'保健：病気の予防']],
    '音楽12': [[0,'歌唱'],[6,'器楽'],[13,'音楽づくり'],[20,'鑑賞']],
    '音楽34': [[0,'歌唱'],[6,'器楽'],[13,'音楽づくり'],[20,'鑑賞']],
    '音楽56': [[0,'歌唱'],[6,'器楽'],[13,'音楽づくり'],[20,'鑑賞']],
  };
  // 長い名前・途中で切れている名前を、ボタン用に短くする（前方一致）
  const SHORT = [
    ['身近な地域や市区町村','身近な地域・市の様子'],['地域に見られる生産','生産や販売の仕事'],['地域の安全','地域の安全を守る働き'],
    ['都道府県','都道府県の様子'],['人々の健康や生活環境','健康や生活環境を支える事業'],['自然災害から','自然災害から人々を守る活動'],['県内の伝統','県内の伝統や文化、先人の働き'],['県内の特色','県内の特色ある地域'],
    ['我が国の国土の様子','国土の様子と国民生活'],['我が国の農業','農業や水産業'],['我が国の工業','工業生産'],['我が国の産業と情報','産業と情報'],['我が国の国土の自然','国土の自然環境'],
    ['我が国の政治','政治の働き'],['我が国の歴史','歴史'],['グローバル化','世界と日本の役割'],
    ['図形についての','図形'],['量と測定','量と測定'],['絵や図を用いた','絵や図で表す'],['三角形や四角形','三角形や四角形'],['長さやかさ','長さ・かさ'],['二等辺三角形','二等辺三角形・正三角形など'],['長さ，重さ','長さ・重さ'],
    ['小数の仕組み','小数とその計算'],['同分母の分数','分数のたし算・ひき算'],['四則に関して','計算のきまり'],['平行四辺形','平行四辺形・ひし形・台形'],['伴って変わる','伴って変わる二つの数量'],['簡単な場合','簡単な割合'],['立方体，直方体','立方体・直方体'],
    ['縮図や拡大図','縮図・拡大図、対称な図形'],['概形','およその形と面積'],['円グラフ','円グラフ・帯グラフ'],['異種の二つの量','単位量当たりの大きさ'],
    ['金属，水，空気','金属、水、空気と温度'],['人の体のつくりと運','人の体のつくりと運動'],['人の体のつくりと働','人の体のつくりと働き'],['雨水の行方','雨水の行方と地面'],['植物の発芽','植物の発芽、成長、結実'],['流れる水','流れる水の働き'],['植物の養分','植物の養分と水'],
    ['公共物や公共施設','公共物・公共施設'],['身近な自然を観察','自然・季節・行事'],['身近な自然を利用','遊び'],['動物を飼ったり','動物・植物'],['自分たちの生活や地域の出来事','伝え合い'],['自分自身の生活や成長','自分の成長'],
    ['身の回りにある形の概形','およその形と面積'],['異種の','単位量当たりの大きさ'],['我が国の言語文化','言語文化'],['話や文章に含まれている情報','情報の扱い方'],
    ['自分の成長と','自分の成長と家族'],['家族や地域の人々','家族や地域の人々との関わり'],['家族・家庭生活について','課題と実践'],['生活を豊かにする','布を用いた製作'],
  ];
  function shortName(name){ name = name.replace(/^[^：]+：/,''); const hit = SHORT.find(([x])=>name.startsWith(x)); return hit ? hit[1] : name.replace(/，/g,'、'); }
  function unitName(c, i, ranges){
    if(ranges) return ranges.filter(([a])=>a<=i).at(-1)[1];
    if(subj()==='国語'){   // 参照番号のない文は、観点と内容から領域を決める
      if(c.k==='知') return '言葉や漢字';
      if(!c.grp) return /書こう/.test(c.t) ? '書くこと' : '話すこと・聞くこと';
    }
    const t = (c.grp||'').replace(/^[ＡＢＣ]?\s*\(\d+\)/,'').replace(/[「」]/g,'');
    const hit = SHORT.find(([a])=>t.startsWith(a));
    return hit ? hit[1] : t.replace(/，/g,'、') || 'そのほか';
  }
  const PICK = { src:'cs', unit:null, view:null, grade:'B' };
  // 選べる文の一覧。make(評価) で所見の文にする
  function sources(src=PICK.src, g=S().grade){
    if(src==='ex') return KS.map(k=>({k, t:'', unit:'文例', make:v=>P.tantou[subj()][k]['ABC'.indexOf(v)]}));
    if(src==='nier'){
      const ranges = RANGES[subj()+currKey(subj(), g)];
      return nierItems(subj(), g).map((c,i)=>({k:c.k, t:c.t, unit:unitName(c,i,ranges), make:v=>nierSentence(c.t, {A:'teimasu',C:'c'}[v] || 'teimashita')}));
    }
    const areas = (C.subjects[subj()]||{})[currKey(subj(), g)] || [];
    return areas.flatMap(a=>{
      const name = a.name.replace(/^[^：]+：/,''), hit = SHORT.find(([x])=>name.startsWith(x));
      const unit = hit ? hit[1] : name.replace(/，/g,'、');
      return a.items.flatMap(it=>splitItem(it.t, g, subj(), it.k).map(t=>({k:it.k, t, unit, make:v=>csSentence(t, it.k, v)})));
    });
  }
  // 指導事項を、所見にしやすい1文ずつに分ける（g=学年, sb=教科, k=観点）
  function splitItem(t, g, sb, k){
    const z2h = x => '１２３４５６'.indexOf(x)+1; let mine = true;
    return t.replace(/（以下「[^」]*」という。）/g,'').replace(/〔[^〕]*〕/g,'')
      .replace('次の関係','被除数，除数，商，余りの関係').split('。').map(x=>x.trim())
      .filter(x=>x && !x.includes('＝') && !/^(その際|なお|ただし)/.test(x))   // 式と補足は所見に使わない
      .filter(x=>{ const m = x.match(/^第([１-６])学年(?:及び第([１-６])学年)?(?:の各学年)?においては，/); if(m) mine = [m[1],m[2]].some(y=>y && z2h(y)===g); return mine; })   // 続く「また，」の文も同じ学年の扱い
      .map(x=>x.replace(/^また，/,'').replace(/^第[１-６]学年(及び第[１-６]学年)?(の各学年)?においては，/,''))
      .map(x=>{
        if(/(関わり|特徴)$/.test(x)) return x + (g>=5 ? 'について理解すること' : 'について気付くこと');           // 音楽：名詞で終わる事項
        if((sb==='理科' || /^体は，/.test(x)) && k==='知' && !/(理解する|身に付ける)こと$/.test(x)) return x.replace(/こと$/,'') + 'ことを理解すること';   // 理科・保健：事実だけの事項
        return x;
      }).map(x=>x+'。');
  }
  function csSentence(t, k, v){
    const stem = toStem(autoFix(t).text);
    if(/うとする$/.test(stem)) return v==='C' ? stem+'姿が見られるようになってきています。' : stem.replace(/うとする$/,'うとしています。');
    if(v!=='A' && v!=='C' && /(理解する|気づく)$/.test(stem)) return stem.replace(/する$/,'していました。').replace(/気づく$/,'気づいていました。');
    return applyEnding(stem, v==='C' ? 'c2' : k==='態' ? 'sugata' : v==='A' ? 'naru' : 'dekita');
  }
  // 一覧には、選んだ評価に合わせた「できあがりの文」を出す。見えている文がそのまま入る
  function renderItems(){
    const all = sources(), ex = PICK.src==='ex';
    if(noA() && PICK.grade==='A') PICK.grade = 'B';
    $('#kSrc').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed', b.dataset.s===PICK.src));
    const units = [...new Set(all.map(c=>c.unit))];
    if(ex) PICK.unit = '文例';
    if(!units.includes(PICK.unit)) PICK.unit = PICK.view = null;
    $('#kUnits').classList.toggle('hidden', ex); $('#kUnitsH').classList.toggle('hidden', ex);
    $('#kUnits').innerHTML = units.map((u,i)=>`<button type="button" data-i="${i}" aria-pressed="${u===PICK.unit}">${esc(u)}</button>`).join('');
    $('#kUnits').querySelectorAll('button').forEach(b=>b.onclick=()=>{ PICK.unit = units[+b.dataset.i]; PICK.view = null;
      const h = head(), a = areaLabel(PICK.unit); if(h.mode==='area' && areas().includes(a) && h.area!==a){ h.area = a; saveDB(); renderHead(); showUnit(); }
      renderItems(); $('#kItems').scrollTop = 0; $(`#kUnits [data-i="${b.dataset.i}"]`).focus(); });
    $('#kAfter').classList.toggle('hidden', !PICK.unit);
    if(!PICK.unit) return;
    $('#kGrade').innerHTML = [['A','A 十分満足'],['B','B おおむね満足'],['C','C 努力を要する']].map(([v,t])=>`<button type="button" data-v="${v}" aria-pressed="${PICK.grade===v}" ${v==='A' && noA() ? 'disabled' : ''}>${t}</button>`).join('');
    $('#kGrade').querySelectorAll('button').forEach(b=>b.onclick=()=>{ PICK.grade = b.dataset.v; renderItems(); $(`#kGrade [data-v="${b.dataset.v}"]`).focus(); });
    const inUnit = all.filter(c=>c.unit===PICK.unit), noView = inUnit.every(c=>c.k==='全');
    $('#kViews').classList.toggle('hidden', noView); $('#kViewsH').classList.toggle('hidden', noView);
    $('#kViews').innerHTML = [['','すべて'],...KS.map(k=>[k, k==='態' ? '主体的な態度' : K_NAME[k]])].map(([k,t])=>`<button type="button" data-k="${k}" aria-pressed="${(PICK.view||'')===k}" ${!k || inUnit.some(c=>c.k===k) ? '' : 'disabled'}>${t}</button>`).join('');
    $('#kViews').querySelectorAll('button').forEach(b=>b.onclick=()=>{ PICK.view = b.dataset.k || null; renderItems(); $('#kItems').scrollTop = 0; $(`#kViews [data-k="${b.dataset.k}"]`).focus(); });
    const p = active(), pre = len(prefix());
    const its = inUnit.filter(c=>!PICK.view || c.k===PICK.view).map(c=>({...c, text:autoFix(c.make(PICK.grade)).text}));
    $('#kItems').innerHTML = its.map((c,i)=>`<div class="item"><span class="kt k-${c.k}">${c.k}</span><span>${esc(c.text)} <span class="cnt${pre+len(c.text)>60?' long':''}">書き出しを入れて${pre+len(c.text)}字</span></span>
      <span class="item-b"><button type="button" class="btn sm" data-new="${i}">新しいパターンに</button>${p?`<button type="button" class="btn sm primary" data-add="${i}">「${markOf(p)}」に足す</button>`:''}</span></div>`).join('');
    const mark = (q,c) => { if(KS.includes(c.k) && !q.c[c.k]) q.c[c.k] = PICK.grade; };
    $('#kItems').querySelectorAll('[data-new]').forEach(b=>b.onclick=()=>{
      const c = its[+b.dataset.new]; keep('パターンの追加'); const q = addPat({}, autoFix(prefix()+c.text).text); mark(q,c); saveDB(); render();
      toast(`パターン「${markOf(q)}」をつくりました`);
    });
    $('#kItems').querySelectorAll('[data-add]').forEach(b=>b.onclick=()=>{
      const c = its[+b.dataset.add]; keep('文の追加'); p.text = autoFix((p.text.trim() || prefix()) + c.text).text; mark(p,c); saveDB(); render();
      toast(`パターン「${markOf(p)}」に足しました`);
    });
  }

  /* ---------------- まとめてつくる（1画面に1つずつ選ぶ） ---------------- */
  // 学年 → 単元・領域 → 文を確かめる、の順。文は下の「文を加える」と同じ関数でつくる（書き方のきまりは変えない）
  const ANY = 'どの単元でも使える文';
  let bulk = null;   // {step, grades, units, vals, off:入れない文, pickAt:{単元|観点: 候補の番号}, end:{評価 または 文のid: 文末のid}, open:文末を選んでいるところ}
  // 同じ文のもとを使う学年だけを、いっしょにつくれるようにする（家庭科の5・6年など）
  const sameBand = () => [1,2,3,4,5,6].filter(g=>subjectsFor(g).includes(subj()) && currKey(subj(),g)===currKey(subj(),S().grade));
  const setOf = g => (store().sets[`${g}|${S().term}|${subj()}`] ??= []);
  const bulkSteps = () => [...(sameBand().length>1 ? [['grade','学年']] : []), ['unit','単元・領域'], ['check','文を確かめる']];
  function candidates(unit, k, g){
    const ex = sources('ex', g).filter(c=>c.k===k);
    if(unit===ANY) return ex;
    const own = ['nier','cs'].flatMap(s=>sources(s, g)).filter(c=>c.unit===unit && c.k===k), seen = new Set();
    const list = own.map(c=>({...c, n:Math.max(...['A','B','C'].map(v=>len(c.make(v))))})).filter(c=>{ const t = c.make('B'); return !seen.has(t) && seen.add(t); });
    // 1教科40〜60字の目安に収まる文 → 基本の文例 → 長すぎる文（短い順）の順に出す
    const pre = len(prefix(unit)), rank = c => { const n = pre+c.n; return !c.n ? 500 : n>60 ? 1000+n : Math.abs(n-50); };
    return [...list, ...ex].sort((a,b)=>rank(a)-rank(b));
  }
  function bulkUnits(){
    const has = new Set(), g = S().grade;
    for(const s of ['cs','nier']) for(const c of sources(s, g)) if(KS.includes(c.k)) has.add(c.unit);
    return [ANY, ...has];
  }
  // 選んだ単元×観点ごとの文。row.items は A・B・C の3文
  function bulkRows(g=S().grade){
    return bulk.units.flatMap(unit=>KS.map(k=>{
      const all = candidates(unit, k, g), at = (bulk.pickAt[unit+'|'+k]||0) % (all.length||1), c = all[at];
      return c && {unit, k, more:all.length>1, items:['A','B','C'].filter(v=>bulk.vals.includes(v) && !(v==='A' && noA(g)))
        .map(v=>{ const id = [unit,k,v].join('|'), text = autoFix(prefix(unit)+c.make(v)).text, ends = endingChoices(text, v==='C');
          return {id, v, ends, text:(ends.find(e=>e.id===(bulk.end[id] ?? bulk.end[v])) || {text}).text}; })};
    }).filter(Boolean));
  }
  // つくる分だけを学年ごとに。同じ文がもうあるときは入れない
  function bulkPlan(){
    return bulk.grades.map(g=>{
      const seen = new Set(setOf(g).map(p=>p.text));
      return {g, list:bulkRows(g).flatMap(r=>r.items.filter(x=>!bulk.off.has(x.id) && !seen.has(x.text) && seen.add(x.text)).map(x=>({c:{[r.k]:x.v}, text:x.text, area:areas().includes(r.unit) ? r.unit : undefined})))};
    });
  }
  function bulkOpen(){ bulk = {step:0, grades:[S().grade], units:[], vals:['A','B','C'], off:new Set(), pickAt:{}, end:{}, open:null}; bulkDraw(true); }
  function bulkClose(){ bulk = null; $('#kBulk').classList.add('hidden'); $('#kWork').classList.remove('hidden'); }
  function bulkDraw(top){
    const steps = bulkSteps(), [name] = steps[bulk.step], el = $('#kBulk');
    $('#kWork').classList.add('hidden'); el.classList.remove('hidden');
    const card = (a, label, on, x='') => `<button type="button" class="bk-c" data-b="${esc(a)}" aria-pressed="${!!on}" ${x}>${label}</button>`;
    let q, body, next = '';
    if(name==='grade'){
      const gs = sameBand(), both = gs.length===bulk.grades.length;
      q = 'どの学年の分をつくりますか？';
      body = `<div class="bk-grid">${card('grades:'+gs.join(','), `${gs.join('年と')}年`, both)}${gs.map(g=>card('grades:'+g, `${g}年だけ`, !both && bulk.grades[0]===g)).join('')}</div>`;
    } else if(name==='unit'){
      q = 'どの単元・領域の文をつくりますか？';
      body = `<p class="lead">いくつでも選べます。</p><div class="bk-grid">${bulkUnits().map((u,i)=>card('unit:'+i, esc(u), bulk.units.includes(u))).join('')}</div>`;
      next = `<button type="button" class="btn primary" data-b="next" ${bulk.units.length?'':'disabled'}>${bulk.units.length ? `次へ（${bulk.units.length}つ選択中）` : '次へ'}</button>`;
    } else {
      const plan = bulkPlan(), n = plan.reduce((a,x)=>a+x.list.length, 0), h = head(), ks = subjKa(subj()), u = $('#kUnit').value.trim();
      const shown = new Set(), everywhere = t => bulk.grades.every(g=>setOf(g).some(p=>p.text===t));
      const names = v => END_NAMES[v==='C' ? 'c' : 'pos'];
      const endRow = (key, list, on) => `<div class="ends" role="group" aria-label="文末">${list.map(([id,t])=>`<button type="button" data-b="${esc(`end:${id}:${key}`)}" aria-pressed="${on===id}">${esc(t)}</button>`).join('')}</div>`;
      q = '入れない文は、押して外します';
      const heads = [['subj',`${ks}では、`],...(areas().length ? [['area',`${ks}の〈領域〉の学習では、`]] : []),...(u ? [['unit', prefixOf('unit')]] : [])];
      body = `<div class="bk-set"><div><b>書き出し</b><div class="pick">${heads.map(([m,t])=>`<button type="button" data-b="head:${m}" aria-pressed="${h.mode===m}">${esc(t)}</button>`).join('')}</div></div>
        <div><b>評価</b><div class="pick">${['A','B','C'].map(v=>`<button type="button" data-b="val:${v}" aria-pressed="${bulk.vals.includes(v)}" ${v==='A' && bulk.grades.every(g=>noA(g)) ? 'disabled' : ''}>${v}</button>`).join('')}</div></div>
        <div><b>文末（評価ごとにまとめて）</b><div class="pick">${bulk.vals.slice().sort().map(v=>`<button type="button" data-b="open:${v}" aria-expanded="${bulk.open===v}">${v}：${esc(names(v).find(([id])=>id===bulk.end[v])?.[1] || 'おまかせ')}</button>`).join('')}</div>
          ${bulk.vals.includes(bulk.open) ? endRow(bulk.open, [['','おまかせ'],...names(bulk.open)], bulk.end[bulk.open]||'')+'<p class="lead" style="margin:0">その文末にできない文は、そのまま残します。</p>' : ''}</div></div>`
        + bulkRows(bulk.grades.at(-1)).map((r,i,a)=>`${i && a[i-1].unit===r.unit ? '' : `<h3 class="bk-u">${esc(r.unit)}</h3>`}<div class="bk-r"><div class="bk-rh"><b>${K_NAME[r.k]}</b>${r.more ? `<button type="button" class="btn sm" data-b="other:${esc(r.unit+'|'+r.k)}">別の文にする</button>` : ''}</div>
          ${r.items.map(x=>{ const dup = everywhere(x.text) ? 'もうあります' : shown.has(x.text) ? '上と同じ文' : '', l = len(x.text); if(!bulk.off.has(x.id)) shown.add(x.text); const c = card('item:'+x.id, `<span class="bk-v">${r.k}${x.v}</span><span class="bk-t">${esc(x.text)}</span><span class="cnt${l>60?' long':''}">${dup || l+'字'}</span>`, !dup && !bulk.off.has(x.id), dup ? 'disabled' : '');
            return `<div class="bk-i">${c}${x.ends.length>1 ? `<button type="button" class="btn sm" data-b="${esc('open:'+x.id)}" aria-expanded="${bulk.open===x.id}" aria-label="${r.k}${x.v}の文末を選ぶ">文末</button>` : ''}</div>`
              + (bulk.open===x.id ? endRow(x.id, x.ends.map(e=>[e.id,e.label]), x.ends.find(e=>e.text===x.text)?.id) : ''); }).join('')}</div>`).join('');
      next = `<button type="button" class="btn primary" data-b="make" ${n?'':'disabled'}>${n ? (plan.length>1 ? `${plan.map(x=>`${x.g}年に${x.list.length}個`).join('、')}つくる` : `${n}個つくる`) : 'つくる文がありません'}</button>`;
    }
    el.innerHTML = `<div class="bk-top"><button type="button" class="btn" data-b="${bulk.step ? 'back' : 'close'}">${bulk.step ? '← 前へ' : '← やめる'}</button><b>${esc(subj())}のパターンをまとめてつくる</b></div>
      <ol class="bk-steps">${steps.map(([,t],i)=>`<li class="${i<bulk.step?'d':''}" ${i===bulk.step?'aria-current="step"':''}>${t}</li>`).join('')}</ol>
      <h2 class="bk-q" tabindex="-1">${q}</h2>${body}${next ? `<div class="bk-foot">${next}</div>` : ''}`;
    if(top){ window.scrollTo({top:0}); el.querySelector('.bk-q').focus({preventScroll:true}); }
  }
  function bulkMake(){
    const plan = bulkPlan().filter(x=>x.list.length), grades = plan.map(x=>x.g), term = S().term;
    if(!grades.includes(S().grade)){ const g = $('#grade'), was = bulk; g.value = grades[0]; g.dispatchEvent(new Event('change')); bulk = was; }   // つくった学年の一覧を見せる
    keep('まとめてつくる', grades.filter(g=>g!==S().grade).map(g=>`${g}|${term}|${subj()}`));
    for(const {g,list} of plan) for(const x of list) addPat(x.c, x.text, x.area, setOf(g));
    activeId = null; look = {'知':'','思':'','態':''}; bulkClose(); saveDB(); go('list');
    toast(plan.map(x=>`${x.g}年に${x.list.length}個`).join('、')+'つくりました');
  }
  $('#kBulk').onclick = e => {
    const b = e.target.closest('[data-b]'); if(!b || !bulk) return;
    const key = b.dataset.b, i = key.indexOf(':'), a = i<0 ? key : key.slice(0,i), v = key.slice(i+1);
    if(a==='close'){ bulkClose(); return go(view); }
    if(a==='back'){ bulk.step--; return bulkDraw(true); }
    if(a==='next'){ bulk.step++; return bulkDraw(true); }
    if(a==='make') return bulkMake();
    if(a==='grades'){ bulk.grades = v.split(',').map(Number); bulk.step++; return bulkDraw(true); }
    const flip = (list,x) => list.includes(x) ? list.filter(y=>y!==x) : [...list,x];
    if(a==='unit'){ const us = bulkUnits(); bulk.units = flip(bulk.units, us[+v]).sort((x,y)=>us.indexOf(x)-us.indexOf(y)); }
    if(a==='open') bulk.open = bulk.open===v ? null : v;
    if(a==='end'){ const j = v.indexOf(':'), id = v.slice(0,j), at = v.slice(j+1);
      if(id) bulk.end[at] = id; else delete bulk.end[at];
      if(at.length===1) for(const x of Object.keys(bulk.end)) if(x.endsWith('|'+at)) delete bulk.end[x]; }   // まとめて選び直したら、1文ずつの選択より優先する
    if(a==='val') bulk.vals = flip(bulk.vals, v);
    if(a==='head'){ head().mode = v; saveDB(); renderHead(); showUnit(); renderItems(); }
    if(a==='other'){ bulk.pickAt[v] = (bulk.pickAt[v]||0)+1; for(const x of Object.keys(bulk.end)) if(x.startsWith(v+'|')) delete bulk.end[x]; }
    if(a==='item'){ if(!bulk.off.delete(v)) bulk.off.add(v); }
    bulkDraw(); [...$('#kBulk').querySelectorAll('[data-b]')].find(x=>x.dataset.b===key)?.focus({preventScroll:true});
  };
  document.querySelectorAll('#kWork [data-bulk]').forEach(b=>b.onclick=bulkOpen);

  function onContext(){
    if(bulk) bulkClose();
    const list = subjectsFor(S().grade), want = curSubj || store().subj, had = list.includes(want);
    curSubj = had ? want : list[0];
    // 前に選んだ教科があれば評価から始める。その学年にない教科なら選び直す
    if(!had) view = 'subj'; else if(view==='use') view = 'look'; else if(view==='subj' && !started && store().subj) view = 'look';
    started = true;
    $('#kUnit').value = store().units[keyOf()] || '';
    renderHead();
    activeId = copiedId = null; look = {'知':'','思':'','態':''}; undo = []; PICK.unit = PICK.view = null; render(); renderItems();
  }
  $('#kUnit').oninput = ()=>{ store().units[keyOf()] = $('#kUnit').value; saveDB(); $('#kHeadNow').textContent = `書き出し：${prefix()}　文のもとも変えられます`; showUnit(); renderItems(); };
  $('#kUnitAll').onclick = ()=>{ const ps = stale(); keep('単元名の反映'); ps.forEach(p=>{ p.text = rePrefix(p.text, p.area); }); saveDB(); render(); toast(`${ps.length}個のパターンの書き出しを替えました`); };
  $('#kUndo').onclick = ()=>{ const u = undo.pop(); if(!u) return; pats().splice(0, Infinity, ...JSON.parse(u.list)); for(const [k,j] of u.others) store().sets[k] = JSON.parse(j); activeId = u.activeId; typing = null; saveDB(); render(); renderItems(); toast(`「${u.label}」を元に戻しました`); };
  $('#grade').addEventListener('change', onContext); $('#term').addEventListener('change', onContext);
  $('#kSrc').querySelectorAll('button').forEach(b=>b.onclick=()=>{ if(PICK.src===b.dataset.s) return; PICK.src = b.dataset.s; PICK.unit = PICK.view = null; renderItems(); });
  $('#kSubj').addEventListener('recheck', render);   // 設定で Excel のチェックを切り替えたとき
  document.addEventListener('tabshown', e=>{ if(e.detail==='kyouka') render(); });   // 隠れている間は欄の高さを測れないので、開いたときに描き直す
  $('#kLookGo').onclick = ()=>go('use');
  $('#kListOpen').onclick = ()=>{ activeId = null; go('list'); };
  $('#kAddOpen').onclick = ()=>go('add');
  $('#kNext').onclick = ()=>{ look = {'知':'','思':'','態':''}; copiedId = null; go('look'); };
  $('#kStart').onclick = starter;
  $('#kAdd').onclick = ()=>{ keep('空のパターンの追加'); const p = addPat({}, ''); saveDB(); open(p.id); };
  // 評価のめやす（例：知A）と文を2列でコピー。Excel にもそのまま貼れる
  $('#kCopyAll').onclick = ()=>copyText(pats().filter(p=>p.text.trim()).map(p=>`${condText(p)}\t${oneLine(p.text)}`).join('\n'));
  onContext();
})();
