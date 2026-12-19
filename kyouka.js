// 教科担任：担当教科の所見パターンをつくる
// shoken.html の関数（$, esc, len, autoFix, checkText, nierItems など）を使うので、その後に読み込む。
// パターンは学年・時期・教科ごとに、このブラウザの中だけに保存する。
(() => {
  'use strict';
  const KS = ['知','思','態'];
  const K_NAME = {'知':'知識・技能','思':'思考・判断・表現','態':'主体的に学習に取り組む態度'};
  const MARKS = [...'アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホ'];
  let activeId = null;    // 開いている（書き換え中の）パターン
  let curSubj = '', copiedId = null;
  let look = {'知':'','思':'','態':''};   // 「評価で探す」で選んでいる評価
  let undo = [], typing = null;   // 元に戻す用の控え（教科を変えると空にする）

  const subj = () => curSubj;
  const keyOf = () => `${S().grade}|${S().term}|${subj()}`;
  const store = () => { DB.kyouka ??= {subj:'', sets:{}}; DB.kyouka.units ??= {}; return DB.kyouka; };
  const pats = () => (store().sets[keyOf()] ??= []);
  const active = () => pats().find(p=>p.id===activeId);
  const markOf = p => { const i = pats().indexOf(p); return MARKS[i] || String(i+1); };
  const oneLine = t => t.trim().replace(/[\r\n\t]+/g,'');
  const condText = p => KS.filter(k=>p.c[k]).map(k=>k+p.c[k]).join('・');
  // 一覧が横に並ぶ広い画面だけ、加えたパターンまで動かす（狭い画面では、選んでいる場所から離れないように）
  const reveal = sel => { if(matchMedia('(min-width:1021px)').matches) $(sel)?.scrollIntoView({block:'nearest'}); };
  const noA = () => S().grade===1 && S().term==='前期';   // 1年前期はAをつけない
  // 書き出し：教科名だけ／教科の領域（「国語科の読むことの学習では、」）／単元名。学年・時期・教科ごとに覚える
  const head = () => { const h = (store().heads ??= {})[keyOf()] ??= {}; if(!h.mode) h.mode = (store().units[keyOf()]||'').trim() ? 'unit' : 'subj'; return h; };
  function areas(){
    const list = (C.subjects[subj()]||{})[currKey(subj(), S().grade)] || [];
    return [...new Set(list.map(a=>areaLabel(shortName(a.name))))].filter(Boolean);
  }
  function prefix(){
    const h = head(), u = $('#kUnit').value.trim().replace(/^「|」$/g,'');
    const id = h.mode==='area' ? 'subjArea' : h.mode==='unit' ? 'subjUnit' : 'subj';
    return autoFix(PREFIXES.find(p=>p.id===id).f(subj(), u, h.area||'')).text;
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
    $('#kHeadNow').innerHTML = `新しいパターンの書き出し：<b>${esc(prefix())}</b>`;
  }

  /* ---------------- 元に戻す ---------------- */
  function keep(label){ undo.push({label, list:JSON.stringify(pats()), activeId}); if(undo.length>30) undo.shift(); typing = null; }
  function showUndo(){ const u = undo.at(-1), b = $('#kUndo'); b.disabled = !u; b.title = u ? `「${u.label}」の前に戻します` : ''; }

  /* ---------------- パターンをつくる ---------------- */
  function addPat(c, text){
    const p = {id:'p'+Date.now().toString(36)+Math.random().toString(36).slice(2,6), c:{'知':'','思':'','態':'',...c}, text};
    pats().push(p); return p;
  }
  const missing = () => (noA() ? ['B','C'] : ['A','B','C']).flatMap(v=>KS.map(k=>[k,v]))
    .filter(([k,v])=>!pats().some(p=>KS.every(x=>(p.c[x]||'')===(x===k?v:''))));
  function starter(){
    const T = P.tantou[subj()], want = missing(); if(!want.length) return;
    keep('基本のパターンをつくる');
    for(const [k,v] of want) addPat({[k]:v}, autoFix(prefix()+T[k]['ABC'.indexOf(v)]).text);
    activeId = null; saveDB(); render(); toast(`${want.length}個のパターンをつくりました`);
  }
  // 書き出し（「算数科では、」「算数科の「わり算」の学習では、」）だけを、今の単元名のものに替える
  function rePrefix(t){
    const n = [subjKa(subj()), subj()].join('|');
    return t.replace(new RegExp(`^(?:${n})(?:の「[^」]*」の学習|の[^、。「」]{1,24}の学習)?では、`), ()=>prefix());
  }
  const stale = () => pats().filter(p=>rePrefix(p.text)!==p.text);
  function showUnit(){ const n = stale().length; $('#kUnitAll').classList.toggle('hidden', !n); $('#kUnitAll').textContent = `今ある${n}個のパターンの書き出しにも反映する`; }

  function open(id, focus=true){
    activeId = id; typing = null; render(); renderItems();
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
      <div class="pat-f"><span class="cnt"></span><span class="sp"></span>
        <button type="button" class="btn sm quiet" data-a="up" ${i?'':'disabled'}>↑ 上へ</button><button type="button" class="btn sm quiet" data-a="down" ${i<pats().length-1?'':'disabled'}>↓ 下へ</button>
        <button type="button" class="btn sm quiet" data-a="dup">複製</button><button type="button" class="btn sm quiet danger" data-a="del">削除</button>${copy}</div>
      <ul class="issues"></ul></div>`;
  }
  // 「評価で探す」：パターンの評価（空でないもの）が、選んだ評価とすべて同じなら使える。評価の多く合うものを先に
  const looking = () => KS.some(k=>look[k]);
  const lookText = () => KS.filter(k=>look[k]).map(k=>k+look[k]).join('・');
  const fits = p => KS.every(k=>!p.c[k] || p.c[k]===look[k]);
  const score = p => KS.filter(k=>p.c[k]).length;
  function renderLook(ps){
    $('#kLookPick').classList.toggle('hidden', !ps.length); $('#kLookMsg').classList.toggle('hidden', !ps.length);
    $('#kLookPick').innerHTML = KS.map(k=>`<div role="group" aria-label="${K_NAME[k]}"><span title="${K_NAME[k]}">${k}</span>${['A','B','C'].map(v=>`<button type="button" data-k="${k}" data-v="${v}" aria-pressed="${look[k]===v}">${v}</button>`).join('')}</div>`).join('')
      + `<button type="button" class="btn sm quiet" id="kLookClear" ${looking()?'':'disabled'}>すべて表示</button>`;
    $('#kLookPick').querySelectorAll('[data-k]').forEach(b=>b.onclick=()=>{ const {k,v} = b.dataset; look[k] = look[k]===v ? '' : v; render(); $(`#kLookPick [data-k="${k}"][data-v="${v}"]`).focus(); });
    $('#kLookClear').onclick = ()=>{ look = {'知':'','思':'','態':''}; render(); };
    const none = KS.flatMap(k=>(noA() ? ['B','C'] : ['A','B','C']).filter(v=>!ps.some(p=>p.c[k]===v)).map(v=>k+v));
    const hit = ps.filter(fits).length;
    $('#kLookMsg').innerHTML = (looking()
      ? (hit ? `<b>${esc(lookText())}</b> の児童に使えるパターン：${hit}個（評価の多く合う順）` : `<b>${esc(lookText())}</b> に合うパターンがありません。<button type="button" class="btn sm" id="kLookNew">この評価でパターンをつくる</button>`)
      : 'その児童の評価を選ぶと、使えるパターンだけを出します。')
      + (none.length ? `<br><span class="k-none">まだ文がない評価：${none.join('・')}</span>` : '');
    const nb = $('#kLookNew'); if(nb) nb.onclick = ()=>{ keep('パターンの追加'); const q = addPat({...look}, prefix()); saveDB(); open(q.id); toast(`${lookText()} のパターンをつくりました。文を書き足してください`); };
  }
  function render(){
    const ps = pats(), n = missing().length;
    const shown = looking() ? ps.filter(p=>p.id===activeId || fits(p)).sort((a,b)=>score(b)-score(a)) : ps;
    $('#kWho').textContent = `${S().grade}年　${S().term}　${subj()}`;
    $('#kStart').disabled = !n; $('#kStart').textContent = !ps.length ? '基本のパターンをつくる' : n ? `足りない基本のパターンを足す（${n}個）` : '基本のパターンはそろっています';
    $('#kCopyAll').disabled = !ps.length;
    $('#kExcel').textContent = S().term==='学年末' ? `「コピー」した文は、成績所見入力の Excel の「${EXCEL.SHEET}」${EXCEL.COL[subj()]}列（${subj()}）に、そのまま貼れます。` : '';
    renderLook(ps);
    $('#kPats').innerHTML = shown.length ? shown.map(card).join('') : ps.length ? '' : '<div class="empty">まだパターンがありません。「基本のパターンをつくる」を押すと、ここに並びます。</div>';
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
    on('up', move(-1)); on('down', move(1));
    on('dup', ()=>{ keep('複製'); const q = addPat({...p.c}, p.text); ps.splice(ps.indexOf(p)+1, 0, ps.pop()); saveDB(); open(q.id); toast(`「${markOf(q)}」に複製しました`); });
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
    if(!ul){ const w = list.filter(x=>x.lv!=='info' || x.fix).length; el.querySelector('.pat-w').textContent = w ? `赤ペン ${w}` : ''; return; }
    ul.innerHTML = list.map((x,i)=>`<li class="issue ${x.lv}"><span class="lv">${{error:'要修正',warn:'注意',info:'確認'}[x.lv]}</span><div class="body">${x.msg}${x.sub?`<div class="sub">${x.sub}</div>`:''}</div>${x.fix?`<button type="button" class="btn sm" data-fix="${i}">直す</button>`:''}</li>`).join('');
    ul.querySelectorAll('[data-fix]').forEach(b=>b.onclick=()=>{ keep('赤ペンの修正'); p.text = list[+b.dataset.fix].fix(p.text); saveDB(); render(); });
  }
  /* ---------------- 評価規準をボタンで選ぶ ---------------- */
  // 元の資料に区分がない（または区分が正しく取れていない）教科は、並び順で区切る：[始まりの番号, 名前]
  const RANGES = {
    '生活12': [[0,'学校'],[11,'家庭'],[22,'地域'],[32,'公共物・公共施設'],[42,'自然・季節・行事'],[51,'遊び'],[62,'動物・植物'],[72,'伝え合い'],[80,'自分の成長']],
    '体育12': [[0,'体つくりの運動遊び'],[3,'器械・器具の運動遊び'],[9,'走・跳の運動遊び'],[12,'水遊び'],[15,'ゲーム'],[19,'表現リズム遊び']],
    '体育34': [[0,'体つくり運動'],[4,'器械運動'],[9,'走・跳の運動'],[15,'水泳運動'],[18,'ゲーム'],[23,'表現運動'],[27,'保健：健康な生活'],[32,'保健：体の発育・発達']],
    '体育56': [[0,'体つくり運動'],[4,'器械運動'],[9,'陸上運動'],[15,'水泳運動'],[19,'ボール運動'],[24,'表現運動'],[28,'保健：心の健康'],[33,'保健：けがの防止'],[36,'保健：病気の予防']],
    '音楽12': [[0,'歌唱'],[4,'器楽'],[9,'音楽づくり']],
    '音楽34': [[0,'歌唱'],[4,'器楽'],[9,'音楽づくり']],
    '音楽56': [[0,'歌唱'],[4,'器楽'],[9,'音楽づくり']],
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
  function sources(){
    const g = S().grade;
    if(PICK.src==='ex') return KS.map(k=>({k, t:'', unit:'文例', make:v=>P.tantou[subj()][k]['ABC'.indexOf(v)]}));
    if(PICK.src==='nier'){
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
      reveal(`#kPats [data-p="${q.id}"]`); toast(`パターン「${markOf(q)}」をつくりました`);
    });
    $('#kItems').querySelectorAll('[data-add]').forEach(b=>b.onclick=()=>{
      const c = its[+b.dataset.add]; keep('文の追加'); p.text = autoFix((p.text.trim() || prefix()) + c.text).text; mark(p,c); saveDB(); render();
      reveal('#kPats .pat.on'); toast(`パターン「${markOf(p)}」に足しました`);
    });
  }

  function onContext(){
    const list = subjectsFor(S().grade), want = curSubj || store().subj;
    curSubj = list.includes(want) ? want : list[0];
    $('#kSubj').innerHTML = list.map(s=>`<button type="button" data-s="${s}" aria-pressed="${s===curSubj}">${s}</button>`).join('');
    $('#kSubj').querySelectorAll('button').forEach(b=>b.onclick=()=>{ curSubj = store().subj = b.dataset.s; saveDB(); onContext(); $(`#kSubj [data-s="${curSubj}"]`).focus(); });
    $('#kUnit').value = store().units[keyOf()] || '';
    renderHead();
    activeId = copiedId = null; look = {'知':'','思':'','態':''}; undo = []; PICK.unit = PICK.view = null; render(); renderItems();
  }
  $('#kUnit').oninput = ()=>{ store().units[keyOf()] = $('#kUnit').value; saveDB(); $('#kHeadNow').innerHTML = `新しいパターンの書き出し：<b>${esc(prefix())}</b>`; showUnit(); renderItems(); };
  $('#kUnitAll').onclick = ()=>{ const ps = stale(); keep('単元名の反映'); ps.forEach(p=>{ p.text = rePrefix(p.text); }); saveDB(); render(); toast(`${ps.length}個のパターンの書き出しを替えました`); };
  $('#kUndo').onclick = ()=>{ const u = undo.pop(); if(!u) return; pats().splice(0, Infinity, ...JSON.parse(u.list)); activeId = u.activeId; typing = null; saveDB(); render(); renderItems(); toast(`「${u.label}」を元に戻しました`); };
  $('#grade').addEventListener('change', onContext); $('#term').addEventListener('change', onContext);
  $('#kSrc').querySelectorAll('button').forEach(b=>b.onclick=()=>{ if(PICK.src===b.dataset.s) return; PICK.src = b.dataset.s; PICK.unit = PICK.view = null; renderItems(); });
  $('#kSubj').addEventListener('recheck', render);   // 設定で Excel のチェックを切り替えたとき
  document.addEventListener('tabshown', e=>{ if(e.detail==='kyouka') render(); });   // 隠れている間は欄の高さを測れないので、開いたときに描き直す
  $('#kJump').onclick = ()=>$('#kList').scrollIntoView({block:'start'});
  $('#kStart').onclick = starter;
  $('#kAdd').onclick = ()=>{ keep('空のパターンの追加'); const p = addPat({}, ''); saveDB(); open(p.id); };
  // 評価のめやす（例：知A）と文を2列でコピー。Excel にもそのまま貼れる
  $('#kCopyAll').onclick = ()=>copyText(pats().filter(p=>p.text.trim()).map(p=>`${condText(p)}\t${oneLine(p.text)}`).join('\n'));
  onContext();
})();
