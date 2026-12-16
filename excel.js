// 成績所見入力の Excel（R8チェッカー機能付 成績所見入力.xlsm）との連携
//  ・Excel のチェッカーで赤くなる語を、赤ペンで先に知らせる（語は excel-words.js）
//  ・Excel の入力シートの列に合わせてコピーする
// Excel のファイルそのものは読み書きしない。
window.EXCEL = (() => {
  'use strict';
  /* ---------------- チェッカーの語 ---------------- */
  // 文字の並びがたまたま同じだけの言葉。Excel では赤くなるが、直さなくてよい
  const CHANCE = {
    '国語で':/外国語で/g, '国語の':/外国語の/g, '社会では':/(地域|現代|国際)社会では/g,
    '明か':/[説証解]明か|明か[りし]/g, 'どうし':/どうし[てよた]/g, '為':/行為/g, '出来':/出来[事上栄]/g,
    'かよい':/なかよい/g, 'の成長':/(自分|自身|自己|心|友達|児童|子ども|人)の成長/g, 'まちが':/まちが(?![いえっ])/g,
    'ぶつ':/どうぶつ|ぶつ[かけ]/g, '雑に':/複雑に/g, '雑な':/複雑な/g, '等の':/[平高均対]等の/g, '等は':/[平高均対]等は/g,
    '斜に':/傾斜に/g, '斜の':/傾斜の/g, '斜を':/傾斜を/g, '時の':/当時の/g, '時は':/当時は/g, '一回':/一回り/g, '世話':/(生き物|動物|植物|野菜|花)[^。]*世話/g,
  };
  // 教科名は「〜科」にそろえるだけなので、ボタンで直せるようにする（音楽だけ Excel の言い換えに「の」が抜けている）
  const SUBJ = { '体育で':'体育科で', '社会では':'社会科では', '算数で':'算数科で', '国語で':'国語科で', '図画工作で':'図画工作科で',
    '体育の':'体育科の', '音楽の':'音楽科の', '算数の':'算数科の', '国語の':'国語科の', '図画工作の':'図画工作科の' };
  const WORDS = [...window.EXCEL_WORDS].sort((a,b)=>b[1].length-a[1].length);   // 長い語を先に
  const R = window.RULES;
  const normal = t => R.notation.reduce((s,r)=>s.replace(r.re, r.to), t);

  // 本校のきまり（R8・表記の約束）では、その書き方が正しい語か
  const keep = {};
  function isSchoolForm(word, pref){
    return keep[word] ??= !!pref && ['','も','る','て','く','を','な','し','っ','に','た'].some(x=>{ const n = normal(pref+x); return n!==pref+x && n.includes(word); });
  }
  // 言い換え先が本校で使わない表現（素晴らしい、立派 など）なら、示さない
  const usable = pref => pref && !/^他の|美しい他の/.test(pref) && !R.banned.some(b=>{ b.re.lastIndex = 0; return b.re.test(pref); });

  // text の中で、Excel で赤くなる語を探す。skip=[[位置,長さ]…] は、ほかの赤ペンで知らせた所
  function hits(text, skip){
    const used = [...skip], fix = new Map(), ok = new Map();
    const overlap = (i,l) => used.some(([a,b])=>i<a+b && a<i+l);
    for(const [cat, word, pref, advice] of WORDS){
      let i = text.indexOf(word); if(i<0) continue;
      const chance = CHANCE[word] ? [...text.matchAll(CHANCE[word])].map(m=>[m.index, m[0].length]) : [];
      for(; i>=0; i = text.indexOf(word, i+word.length)){
        if(overlap(i, word.length)) continue;
        used.push([i, word.length]);
        const to = chance.some(([a,b])=>i<a+b && a<i+word.length) || isSchoolForm(word, pref) ? ok : fix;
        if(!to.has(word)) to.set(word, {cat, word, pref:usable(pref) ? pref : '', advice, subj:SUBJ[word], at:[]});
        to.get(word).at.push([i, word.length]);
      }
    }
    return { fix:[...fix.values()], ok:[...ok.values()] };
  }
  function replaceAt(text, word, to){   // たまたま同じ並びの所（外国語で など）は残す
    const chance = CHANCE[word] ? [...text.matchAll(CHANCE[word])].map(m=>[m.index, m[0].length]) : [];
    return text.replaceAll(word, (m,i)=>chance.some(([a,b])=>i<a+b && a<i+m.length) ? m : to);
  }

  /* ---------------- 入力シートの列 ---------------- */
  const SHEET = '後期総合所見入力';
  const COL = { '行動総評':'C', '学習総評':'E', '国語':'G', '社会':'I', '算数':'K', '理科':'M', '生活':'O', '音楽':'Q', '図画工作':'S', '家庭':'U', '体育':'W', '外国語':'Y' };
  const clean = t => String(t||'').replace(/[\r\n\t]+/g,'');
  // 組み立てた文を、Excel の列ごとに分ける。「今後の期待」の列はないので、最後の列の文に続ける
  function columns(slots, indent){
    const by = {};
    const put = (k,t) => { by[k] = (by[k]||'') + clean(t).trim(); };
    for(const s of slots) if(s.type==='open') put(s.area==='koudou' ? '行動総評' : '学習総評', s.text); else if(s.type==='subj') put(s.subj, s.text);
    const names = () => Object.keys(COL).filter(k=>by[k]);
    const close = slots.filter(s=>s.type==='close').map(s=>clean(s.text).trim()).join('');
    if(close) put(names().at(-1) || '学習総評', close);
    const list = names().map(k=>({name:k, col:COL[k], text:by[k]}));
    if(indent && list.length) list[0].text = '　' + list[0].text;
    return list;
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
  return { hits, replaceAt, columns, render, clean, COL, SHEET };
})();
