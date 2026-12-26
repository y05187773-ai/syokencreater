// 成績所見入力の Excel（R8チェッカー機能付 成績所見入力.xlsm）との連携
//  ・Excel のチェッカーで赤くなる語を、赤ペンで先に知らせる（語は excel-words.js。設定で貼り直して更新できる）
//  ・所見の最終判断は Excel のチェッカー。アプリの表記もこれにそろえる
//  ・Excel の入力シートの列に合わせてコピーする
// Excel のファイルそのものは読み書きしない。
window.EXCEL = (() => {
  'use strict';
  /* ---------------- チェッカーの語 ---------------- */
  // 文字の並びがたまたま同じだけの言葉（Excel では赤くなる。「説明から」の「明か」など）
  const CHANCE = {
    '国語で':/外国語で/g, '国語の':/外国語の/g, '社会では':/(地域|現代|国際)社会では/g,
    '明か':/[説証解]明か|明か[りし]/g, 'どうし':/どうし[てよた]/g, '為':/行為/g, '出来':/出来[事上栄]/g,
    'かよい':/なかよい/g, 'の成長':/(自分|自身|自己|心|友達|児童|子ども|人)の成長/g, 'まちが':/まちが(?![いえっ])/g,
    'ぶつ':/どうぶつ|ぶつ[かけ]/g, '雑に':/複雑に/g, '雑な':/複雑な/g, '等の':/[平高均対]等の/g, '等は':/[平高均対]等は/g,
    '斜に':/傾斜に/g, '斜の':/傾斜の/g, '斜を':/傾斜を/g, '時の':/当時の/g, '時は':/当時は/g, 'する事':/する事[柄象実項物例件故情業態典務]/g, 'した事':/した事[柄象実項物例件故情業態典務]/g, 'の事':/の事[柄象実項物例件故情業態典務]/g, '一回':/一回り/g, '世話':/(生き物|動物|植物|野菜|花)[^。]*世話/g,
  };
  // 教科名は「〜科」にそろえる（音楽だけ Excel の言い換えに「の」が抜けている）
  const SUBJ = { '体育で':'体育科で', '社会では':'社会科では', '算数で':'算数科で', '国語で':'国語科で', '図画工作で':'図画工作科で',
    '体育の':'体育科の', '音楽の':'音楽科の', '算数の':'算数科の', '国語の':'国語科の', '図画工作の':'図画工作科の' };
  // 言い換えがはっきりしていても、意味によっては替えてはいけない語（自動では直さず、知らせるだけ）
  const NO_AUTO = new Set(['従って','の下で','辺を','光り','恥じ','悔い','踏切','マネ','はかる','つとめ','追求','の成長','保険','まちが','味あ','味合','傍に','趣き','係り','一回','一台','和ぐ','一年生','二年生','三年生','四年生','五年生','六年生','自ずから','応え','時は','時の','する時','にいく','いくつ','いくつか','次ぎ','頂き','頂く','致し','致す']);
  const AUTO_CAT = /確認|誤字|表記|横浜/;
  const R = window.RULES;
  let WORDS = [], AUTO = [];
  // 1語の言い換えか（「他の言葉」「〜」「・」で複数あるもの、説明文は除く）
  const plain = (w,p) => p && [...w].length>=2 && !/[・〜～？?。、\s（）()△]|他の|表現|言葉$|など/.test(p) && p!==w;
  function setWords(list){
    const seen = new Set();
    WORDS = list.filter(r=>r && r[1] && !seen.has(r[1]) && seen.add(r[1])).sort((a,b)=>b[1].length-a[1].length);   // 長い語を先に
    AUTO = WORDS.filter(([c,w,p])=>(SUBJ[w] || (AUTO_CAT.test(c) && plain(w,p))) && !NO_AUTO.has(w)).map(([c,w,p])=>[w, SUBJ[w]||p]);
    AUTO.push(['誰','だれ']);   // 1字の語は基本的に自動で直さないが、これは取り違えがない
  }
  setWords(window.EXCEL_WORDS);
  // 言い換え先が本校で使わない表現（素晴らしい、立派 など）なら、示さない
  const usable = pref => pref && !/^他の|美しい他の/.test(pref) && !R.banned.some(b=>{ b.re.lastIndex = 0; return b.re.test(pref); });
  const chanceAt = (text, word) => CHANCE[word] ? [...text.matchAll(CHANCE[word])].map(m=>[m.index, m[0].length]) : [];

  // text の中で、Excel で赤くなる語を探す。skip=[[位置,長さ]…] は、ほかの赤ペンで知らせた所
  //  hit：Excel で赤くなる語 / chance：「説明から」の「明か」のように、文字の並びが同じだけのもの（Excel では赤くなる）
  function hits(text, skip=[]){
    const used = [...skip], hit = new Map(), chance = new Map();
    const overlap = (i,l) => used.some(([a,b])=>i<a+b && a<i+l);
    const auto = new Map(AUTO);
    for(const [cat, word, pref, advice] of WORDS){
      let i = text.indexOf(word); if(i<0) continue;
      const ch = chanceAt(text, word);
      for(; i>=0; i = text.indexOf(word, i+word.length)){
        if(overlap(i, word.length)) continue;
        used.push([i, word.length]);
        const to = ch.some(([a,b])=>i<a+b && a<i+word.length) ? chance : hit;
        if(!to.has(word)) to.set(word, {cat, word, pref:usable(pref) ? (SUBJ[word]||pref) : '', advice, auto:auto.get(word)||'', at:[]});
        to.get(word).at.push([i, word.length]);
      }
    }
    return { hit:[...hit.values()], chance:[...chance.values()] };
  }
  function replaceAt(text, word, to){   // たまたま同じ並びの所（外国語で など）は残す
    const ch = chanceAt(text, word);
    return text.replaceAll(word, (m,i)=>ch.some(([a,b])=>i<a+b && a<i+m.length) ? m : to);
  }
  // Excel の言い換えがはっきりしている語を、まとめて直す（アプリがつくる文も、これを通す）
  function fix(text){
    let t = text; const changes = [];
    for(const [w,to] of AUTO) if(t.includes(w)){ const n = replaceAt(t, w, to); if(n!==t){ changes.push(`${w} → ${to}（Excel）`); t = n; } }
    return { text:t, changes };
  }
  // Excel の「入力規則」シート（A〜E列）をコピーしたものを読む。セルの中の改行は "…" で囲まれて来る
  function parseSheet(tsv){
    const rows = []; let row = [], cell = '', q = false;
    const s = tsv.replace(/\r\n?/g,'\n');
    for(let i=0;i<s.length;i++){
      const c = s[i];
      if(q){ if(c==='"' && s[i+1]==='"'){ cell += '"'; i++; } else if(c==='"') q = false; else cell += c; continue; }
      if(c==='"' && cell==='') q = true; else if(c==='\t'){ row.push(cell); cell=''; } else if(c==='\n'){ row.push(cell); rows.push(row); row=[]; cell=''; } else cell += c;
    }
    if(cell || row.length){ row.push(cell); rows.push(row); }
    const norm = x => String(x||'').replace(/\s+/g,' ').trim().replace(/^※/,'');
    return rows.filter(r=>r[1] && r[1].trim() && r[1].trim()!=='配慮が必要な言葉').map(r=>[norm(r[0]), r[1].trim(), norm(r[2]), norm(r[3])]);
  }

  /* ---------------- 入力シートの列 ---------------- */
  const SHEET = '後期総合所見入力';
  const COL = { '行動総評':'C', '学習総評':'E', '国語':'G', '社会':'I', '算数':'K', '理科':'M', '生活':'O', '音楽':'Q', '図画工作':'S', '家庭':'U', '体育':'W', '外国語':'Y' };
  const clean = t => String(t||'').replace(/[\r\n\t]+/g,'');
  // 組み立てた文を、Excel の列ごとに分ける。「今後の期待」は学習総評（E列）の最後に入れる。
  // indent=true なら、行動総評・学習総評の頭を1字空ける（Excel の見出しに「段落つける」とある）
  function columns(slots, indent){
    const by = {};
    const put = (k,t) => { by[k] = (by[k]||'') + clean(t).trim(); };
    for(const s of slots) if(s.type==='open') put(s.area==='koudou' ? '行動総評' : '学習総評', s.text); else if(s.type==='subj') put(s.subj, s.text);
    for(const s of slots) if(s.type==='close') put('学習総評', s.text);
    return Object.keys(COL).filter(k=>by[k]).map(k=>({name:k, col:COL[k], text:(indent && /総評$/.test(k) ? '　' : '') + by[k]}));
  }

  /* ---------------- 「Excel に貼る」欄 ---------------- */
  // rows=[{name, sheet, col, text, n}]
  function render(el, rows, {term, lead='', note=''} = {}){
    if(term!=='学年末'){
      el.innerHTML = '<p class="xl-h">Excel に貼る</p><p class="xl-note">成績所見入力の Excel で所見を入れるシートは「後期」だけです。画面の上の時期を「学年末」にすると、貼る場所ごとのコピーボタンが出ます。</p>'; return;
    }
    const live = rows.filter(r=>r.text.trim());
    el.innerHTML = `<p class="xl-h">Excel に貼る</p>` + (live.length
      ? `<p class="xl-note">${lead || 'コピーして、その児童の行のセルに貼り付けます。'}</p><ul class="xl">${live.map((r,i)=>`<li><span class="xl-to"><b>${esc(r.name)}</b><span>「${esc(r.sheet)}」の <b>${esc(r.col)}列</b></span></span><span class="cnt">${r.n ?? len(r.text)}字</span><button class="btn sm" type="button" data-i="${i}">コピー</button></li>`).join('')}</ul>${note?`<p class="xl-note">${note}</p>`:''}`
      : '<p class="xl-note">文を書くと、貼る場所ごとのコピーボタンが出ます。</p>');
    el.querySelectorAll('button').forEach(b=>b.onclick = async ()=>{
      const r = live[+b.dataset.i]; await copyText(r.text); toast(`コピーしました。「${r.sheet}」の${r.col}列へ`);
      el.querySelectorAll('li').forEach(x=>x.classList.remove('now')); b.closest('li').classList.add('now');
    });
  }
  function autoList(){ return AUTO.slice(); }
  return { autoList, hits, replaceAt, fix, setWords, parseSheet, count:()=>WORDS.length, columns, render, clean, COL, SHEET };
})();
