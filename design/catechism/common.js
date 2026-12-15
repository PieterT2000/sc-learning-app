// Shared parts of the Catechism page mockups: categories, sample references,
// the question sheet (answer, references, Start) and search.
const CATS = [
  ['What we are to believe', 'God', 1, 12], [null, 'Fall', 13, 19], [null, 'Salvation', 20, 31], [null, 'Benefits of Salvation', 32, 38],
  ['What we are to do', 'Moral Law', 39, 44], [null, 'Ten Commandments', 45, 81], [null, 'Keeping the law', 82, 88], [null, 'Word and Sacraments', 89, 97], [null, 'Prayer', 98, 107],
];
const catOf = id => CATS.find(c => id >= c[2] && id <= c[3]);

// Sample references (KJV). The real list comes from the scripture proofs.
const REFS = {
  1: [['1 Cor. 10:31', 'Whether therefore ye eat, or drink, or whatsoever ye do, do all to the glory of God.'],
      ['Rom. 11:36', 'For of him, and through him, and to him, are all things: to whom be glory for ever. Amen.'],
      ['Ps. 73:25–26', 'Whom have I in heaven but thee? and there is none upon earth that I desire beside thee. My flesh and my heart faileth: but God is the strength of my heart, and my portion for ever.']],
  2: [['2 Tim. 3:16', 'All scripture is given by inspiration of God, and is profitable for doctrine, for reproof, for correction, for instruction in righteousness.'],
      ['Eph. 2:20', 'And are built upon the foundation of the apostles and prophets, Jesus Christ himself being the chief corner stone.'],
      ['1 John 1:3–4', 'That which we have seen and heard declare we unto you, that ye also may have fellowship with us… And these things write we unto you, that your joy may be full.']],
  3: [['2 Tim. 1:13', 'Hold fast the form of sound words, which thou hast heard of me, in faith and love which is in Christ Jesus.']],
};
const refsOf = id => REFS[id] || [['Ps. 119:105', 'Thy word is a lamp unto my feet, and a light unto my path.']];

document.head.insertAdjacentHTML('beforeend', `<style>
:root{--ink:#1f1f1f;--mid:#6b6b6b;--soft:#a3a3a3;--line:#d9d9d9;--fill:#f1f1f1;--fill-2:#e4e4e4;--gold:#e0ac10;--silver:#a9bfd3;--bronze:#a45d2b;--nograde:#55524d}
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;background:#e9e9e7;color:var(--ink);padding:24px;display:flex;gap:32px;align-items:flex-start;flex-wrap:wrap}
.notes{max-width:340px;font-size:14px;line-height:1.55;color:#444}.notes h1{font-size:20px;color:var(--ink);margin-bottom:8px}.notes p{margin-bottom:10px}
.phone{flex:none;width:375px;height:760px;background:#fff;border-radius:36px;border:10px solid #111;position:relative;overflow:hidden;display:flex;flex-direction:column}
.head{display:flex;align-items:center;gap:10px;padding:18px 16px 10px;flex:none}.head h1{font-size:20px;font-weight:600;flex:1}
.ib{width:40px;height:40px;border-radius:50%;border:0;background:none;font-size:22px;cursor:pointer;color:var(--ink);display:flex;align-items:center;justify-content:center}
.body{flex:1;overflow-y:auto;position:relative}
.go{position:absolute;left:24px;right:24px;bottom:22px;height:56px;border-radius:999px;border:1.5px solid var(--ink);background:#fff;font:inherit;font-size:18px;font-weight:500;cursor:pointer;transform:translateY(120px);transition:transform .22s ease-out;z-index:30}
.go.up{transform:none}
.veil{position:absolute;inset:0;background:rgba(255,255,255,.35);backdrop-filter:blur(6px);opacity:0;pointer-events:none;transition:opacity .2s;z-index:20}
.veil.on{opacity:1;pointer-events:auto}
.sheet{position:absolute;left:0;right:0;bottom:0;max-height:88%;overflow-y:auto;background:#fff;border-radius:22px 22px 0 0;box-shadow:0 -4px 24px rgba(0,0,0,.12);padding:10px 22px 100px;transform:translateY(105%);transition:transform .2s ease-out;z-index:25}
.sheet.on{transform:none}.grab{width:40px;height:5px;border-radius:3px;background:var(--line);margin:0 auto 14px}
.qn{font-size:13px;color:var(--mid);letter-spacing:.5px}.qt{font-size:22px;font-weight:600;line-height:1.3;margin:6px 0 14px}.qa{font-size:17px;line-height:1.55}
.refs{margin-top:22px;border-top:1px solid var(--line);padding-top:12px}.refs b{font-size:11px;letter-spacing:1px;text-transform:uppercase;color:var(--mid)}
.ref{display:block;width:100%;text-align:left;font:inherit;font-size:15px;background:none;border:0;border-bottom:1px solid var(--fill-2);padding:10px 0;cursor:default;color:var(--ink)}
.ref i{display:block;font-style:normal;color:var(--mid);font-size:14px;line-height:1.5;margin-top:6px}.ref.open i{display:block}
.srch{position:absolute;inset:0;background:#fff;z-index:40;display:none;flex-direction:column}.srch.on{display:flex}
.srch input{flex:1;font:inherit;font-size:17px;border:1px solid var(--line);border-radius:12px;padding:10px 12px}
.hit{padding:12px 18px;border-bottom:1px solid var(--fill-2);cursor:pointer;font-size:15px;line-height:1.4}.hit small{display:block;color:var(--mid);font-size:13px}
mark{background:var(--fill-2);color:inherit}
</style>`);

// Adds the sheet, Start button and search to a phone. onStart is optional.
function mountShared(phone) {
  phone.insertAdjacentHTML('beforeend', `
    <div class="veil"></div><div class="sheet"><div class="grab"></div><div class="sc"></div></div>
    <button class="go"></button>
    <div class="srch"><div class="head"><input placeholder="Search number, question or answer"><button class="ib x">✕</button></div><div class="body hits"></div></div>`);
  const veil = phone.querySelector('.veil'), sheet = phone.querySelector('.sheet'), go = phone.querySelector('.go'), srch = phone.querySelector('.srch');
  const api = {
    start(label) { go.textContent = 'Start · ' + label; go.classList.add('up'); },
    stop() { go.classList.remove('up'); },
    open(id) {
      const q = QS[id - 1];
      sheet.querySelector('.sc').innerHTML = qHTML(q);
      wireRefs(sheet);
      sheet.scrollTop = 0; sheet.classList.add('on'); veil.classList.add('on'); api.start('Question ' + id);
    },
    close() { sheet.classList.remove('on'); veil.classList.remove('on'); api.stop(); api.onclose && api.onclose(); },
    search() { srch.classList.add('on'); srch.querySelector('input').value = ''; srch.querySelector('.hits').innerHTML = ''; srch.querySelector('input').focus(); },
  };
  veil.onclick = api.close;
  srch.querySelector('.x').onclick = () => srch.classList.remove('on');
  srch.querySelector('input').oninput = e => {
    const t = e.target.value.trim().toLowerCase(), hits = srch.querySelector('.hits');
    if (!t) return hits.innerHTML = '';
    const hl = s => s.replace(new RegExp('(' + t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'ig'), '<mark>$1</mark>');
    hits.innerHTML = QS.filter(q => String(q[0]) === t || (q[1] + ' ' + q[2]).toLowerCase().includes(t)).slice(0, 40)
      .map(q => `<div class="hit" data-id="${q[0]}"><small>Question ${q[0]}</small>${hl(q[1])}<small style="margin-top:4px">${hl(q[2])}</small></div>`).join('') || '<div class="hit"><small>No matches</small></div>';
    hits.querySelectorAll('[data-id]').forEach(h => h.onclick = () => { srch.classList.remove('on'); api.open(+h.dataset.id); });
  };
  phone.querySelectorAll('.find').forEach(b => b.onclick = api.search);
  return api;
}
const qHTML = q => `<div class="qn">QUESTION ${q[0]} · ${catOf(q[0])[1].toUpperCase()}</div><div class="qt">${q[1]}</div><div class="qa">${q[2]}</div>
  <div class="refs"><b>References</b>${refsOf(q[0]).map(r => `<button class="ref">${r[0]}<i>${r[1]}</i></button>`).join('')}</div>`;
const wireRefs = () => {};
const HEAD = `<div class="head"><button class="ib">‹</button><h1>Catechism</h1><button class="ib find" title="Search">⌕</button></div>`;
