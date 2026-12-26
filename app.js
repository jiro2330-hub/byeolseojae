{
const $=i=>document.getElementById(i);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const store={get(k,d){try{const v=localStorage.getItem('mvs:'+k);return v==null?d:JSON.parse(v)}catch(e){return d}},set(k,v){try{localStorage.setItem('mvs:'+k,JSON.stringify(v))}catch(e){}}};
// 개인 자료는 IndexedDB에 (키 'priv'는 바꾸지 않음)
const idb={open(){return new Promise((ok,no)=>{try{const r=indexedDB.open('mvs',1);r.onupgradeneeded=()=>r.result.createObjectStore('kv');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)}catch(e){no(e)}})},
async get(k){try{const d=await this.open();return await new Promise(ok=>{const q=d.transaction('kv').objectStore('kv').get(k);q.onsuccess=()=>ok(q.result);q.onerror=()=>ok(null)})}catch(e){return null}},
async set(k,v){try{const d=await this.open();await new Promise(ok=>{const t=d.transaction('kv','readwrite');t.objectStore('kv').put(v,k);t.oncomplete=ok;t.onerror=ok})}catch(e){}},
async del(k){try{const d=await this.open();await new Promise(ok=>{const t=d.transaction('kv','readwrite');t.objectStore('kv').delete(k);t.oncomplete=ok;t.onerror=ok})}catch(e){}}};

// 분류별 고정 색
const SHELF_COLOR={'주제노트':'#7a3b2e','도서카드':'#2f5d3a','도서 목록':'#5b4a8a','메모':'#8a5a00'};
const CAT_COLOR={'한국 근대문학':'#4a3d2e','동양 고전':'#6b2f2f','서양 고전':'#26405e','기타':'#3d4a55'};
const WORLD_CATS=['한국 근대문학','동양 고전','서양 고전'];
const titles={home:'별서재',mv:'멀티버스',refs:'참고 도서',world:'세상의 책',lib:'서재',search:'찾기',set:'설정'};
let books=[],cat={classics:[],rows:[],bookCount:0},priv=null,scraps={books:[]},qi=0,cur=null,ci=0,view='home';
let S=Object.assign({z:store.get('z',1),lh:1.85,paper:'cream'},store.get('view',{}));

// ── 개인 자료 검사: 올바른 책만 남김
const checkPriv=j=>{if(!j||typeof j!=='object'||!Array.isArray(j.books))return null;const ok=j.books.filter(b=>b&&typeof b==='object'&&typeof b.title==='string'&&typeof b.md==='string'&&b.md.trim().length>0).map(b=>({shelf:typeof b.shelf==='string'?b.shelf:'자료',kind:typeof b.kind==='string'?b.kind:'',title:b.title,md:b.md}));if(!ok.length)return null;const qs=Array.isArray(j.quotes)?j.quotes.filter(q=>q&&typeof q.text==='string'&&q.text.trim()).map(q=>({text:q.text,src:typeof q.src==='string'?q.src:''})):[];return {built:typeof j.built==='string'?j.built:'',books:ok,quotes:qs,skipped:j.books.length-ok.length}};

// ── 장 나누기: ## 기준, 짧은 첫 덩어리(500자 미만)는 다음 장에 합침
const splitMd=(md,title)=>{const parts=md.split(/\n(?=## )/).filter(p=>p.trim());let ch=parts.map((p,j)=>{const m=p.match(/^##\s+(.+)/m);const t=(j===0?((p.match(/^#\s+(.+)/m)||[,'들어가며'])[1]):(m?m[1]:'계속')).replace(/[*`]/g,'');return {t,md:p}});if(ch.length>1&&ch[0].md.replace(/\s/g,'').length<500){ch[1]={t:ch[0].t,md:ch[0].md+'\n\n'+ch[1].md};ch.shift()}return ch.length?ch:[{t:title,md}]};
const splitTxt=(txt,size=8000)=>{const ch=[];let i=0,n=1;while(i<txt.length){let e=Math.min(txt.length,i+size);if(e<txt.length){const k=txt.lastIndexOf('\n\n',e);if(k>i+size/2)e=k}ch.push({t:n+'부',txt:txt.slice(i,e)});i=e;n++}return ch};
const short=t=>t.replace(/^\s*\d+[.)]\s*/,'');
const render=c=>{if(c.txt!=null)return `<pre class="txt">${esc(c.txt.trim())}</pre>`;const t=document.createElement('div');t.innerHTML=DOMPurify.sanitize(marked.parse(c.md));
 t.querySelectorAll('table').forEach(tb=>{const hs=[...tb.querySelectorAll('thead th')].map(h=>h.textContent.trim());const cells=[...tb.querySelectorAll('td')];if(cells.some(td=>td.textContent.trim().length>12))tb.classList.add('st');tb.querySelectorAll('tbody tr').forEach(tr=>[...tr.children].forEach((td,i)=>td.setAttribute('data-l',hs[i]||'')))});
 t.querySelectorAll('a').forEach(a=>{const h=a.getAttribute('href')||'';if(/^https?:/i.test(h)){a.target='_blank';a.rel='noopener'}else{a.setAttribute('data-local',h);a.setAttribute('href','#')}});return t.innerHTML};

const isFav=id=>!!store.get('fav:'+id,0),isDone=id=>!!store.get('done:'+id,0),isSeen=id=>!!store.get('seen:'+id,0);
const addRecent=id=>{const r=store.get('rec',[]).filter(x=>x!==id);r.unshift(id);store.set('rec',r.slice(0,30))};
const markDone=()=>{if(cur&&!isDone(cur.id)){store.set('done:'+cur.id,1);tip('다 읽은 책으로 옮겼습니다.')}};
const cover=b=>`<button class="book" style="--c:${b.c}" data-id="${esc(b.id)}">${isFav(b.id)?'<span class="fv" aria-label="즐겨찾기">★</span>':''}<span class="k">${esc(b.kind)}</span><span class="t">${esc(b.title)}</span><span><span class="m"><span>${b.ch?b.ch.length+'장':esc(b.meta?.author||'')}</span><span class="pc"></span></span><span class="pb"><i></i></span></span></button>`;
const li=b=>`<button class="li" data-id="${esc(b.id)}"><span class="cv" style="--c:${b.c}"></span><span style="min-width:0;flex:1"><b>${esc(b.title)}</b><span>${esc(isDone(b.id)?'다 읽음':(isSeen(b.id)?pctOf(b)+'% 읽음 · '+(store.get('p:'+b.id,0)+1)+'장':(b.kind||'')))}</span></span>${isFav(b.id)?'<span style="color:#e0a400">★</span>':''}</button>`;
const pctOf=b=>{const id=b.id;if(!store.get('seen:'+id,0))return 0;const n=store.get('n:'+id,b.ch?b.ch.length:1),p=store.get('p:'+id,0),f=store.get('f:'+id,0);return Math.min(100,Math.round((p+f)/n*100))};

// ── 책 목록 만들기 (자료가 바뀔 때만; 열어 둔 고전의 장은 유지)
const build=()=>{const keep={};books.forEach(b=>{if(b.ch&&b.meta)keep[b.id]=b.ch});books=[];
 (cat.classics||[]).forEach(c=>{const id='c-'+c.id;books.push({id,shelf:c.scope==='mine'?'related':'world',cat:c.category||'기타',kind:c.lang,title:c.title,meta:c,ch:keep[id]||null,c:CAT_COLOR[c.category]||CAT_COLOR['기타']})});
 (scraps.books||[]).forEach(sb=>books.push({id:'s-'+sb.id,shelf:'scrap',cat:'내가 담은 책',kind:'사진으로 담은 책',title:sb.title,meta:{author:sb.author||'',note:'이 기기에만 저장',source:''},sb,ch:sb.pages.map((p,i)=>({t:p.label?p.label:(i+1)+'번째 사진',txt:p.text})),c:'#2e5e4e'}));
 if(priv)priv.books.forEach((b,i)=>books.push({id:'v-'+i,shelf:'priv',group:b.shelf,kind:b.kind,title:b.title,ch:splitMd(b.md,b.title),c:SHELF_COLOR[b.shelf]||'#1f4e79'}))};

// ── 화면 그리기
const draw=()=>{try{
 const rel=books.filter(b=>b.shelf==='related'),wo=books.filter(b=>b.shelf==='world'),mi=books.filter(b=>b.shelf==='priv');
 const sc=books.filter(b=>b.shelf==='scrap');
 drawQuote();
 const groups=[...new Set(mi.map(b=>b.group))];
 $('mineShelves').innerHTML=(mi.length?groups.map(g=>`<h2>${esc(g)}</h2><div class="grid">${mi.filter(b=>b.group===g).map(cover).join('')}</div>`).join(''):`<button class="row" data-go="set"><span><b>개인 자료 불러오기</b><span>주제노트와 요약 목록은 드라이브의 파일을 불러와야 보입니다</span></span><span class="ar">›</span></button>`)
  +(rel.length?`<h2>관련 고전</h2><div class="grid">${rel.map(cover).join('')}</div>`:'');
 $('refsTitle').textContent=`참고 도서 ${cat.bookCount||0}권`;
 const cats0=[...WORLD_CATS,...new Set(wo.map(b=>b.cat).filter(c=>!WORLD_CATS.includes(c)))];
 const cats=cats0;
 $('worldShelves').innerHTML=(sc.length?`<h2>내가 담은 책 <span style="font-size:.6em;color:var(--mute);font-family:'Noto Sans KR'">이 기기에만</span></h2><div class="grid">${sc.map(cover).join('')}</div>`:'')+(wo.length?cats.filter(c=>wo.some(b=>b.cat===c)).map(c=>`<h2>${esc(c)}</h2><div class="grid">${wo.filter(b=>b.cat===c).map(cover).join('')}</div>`).join('')+(cats.filter(c=>WORLD_CATS.includes(c)&&!wo.some(b=>b.cat===c)).length?`<p class="quiet" style="margin-top:18px">준비 중: ${esc(cats.filter(c=>WORLD_CATS.includes(c)&&!wo.some(b=>b.cat===c)).join(', '))}</p>`:''):`<div class="row" style="display:block"><b>책을 들여놓는 중입니다</b><span>한국 근대문학(김소월, 윤동주, 한용운 등)부터 차례로 꽂힙니다.</span></div>`);
 $('privst').textContent=priv?`이 기기에 ${mi.length}편이 있습니다 (자료 날짜 ${priv.built||'미상'}). 새 파일을 고르면 바뀝니다.`:'드라이브에 둔 개인 자료 파일을 불러오면 주제노트와 요약 목록이 내 책에 보입니다.';
 $('built').textContent='서재 갱신: '+(cat.built||'');
 const rec=store.get('rec',[]).map(id=>books.find(b=>b.id===id)).filter(b=>b&&isSeen(b.id)&&!isDone(b.id));
 const rMv=rec.filter(b=>b.shelf==='priv'||b.shelf==='related'),rWo=rec.filter(b=>b.shelf==='world'||b.shelf==='scrap');
 $('homeBody').innerHTML=`<h2>읽고 있는 책 · 멀티버스</h2>`+(rMv.length?`<div class="list">${rMv.slice(0,4).map(li).join('')}</div>`:`<button class="row" data-go="mv"><span><b>멀티버스 자료 둘러보기</b><span>집필 자료 ${mi.length}편 · 참고 도서 ${cat.bookCount||0}권</span></span><span class="ar">›</span></button>`)
  +`<h2>읽고 있는 책 · 세상의 책</h2>`+(rWo.length?`<div class="list">${rWo.slice(0,4).map(li).join('')}</div>`:`<button class="row" data-go="world"><span><b>세상의 책 둘러보기</b><span>고전 ${wo.length}권 · 내가 담은 책 ${sc.length}권</span></span><span class="ar">›</span></button>`);
 drawLib();drawBooks();refresh();
}catch(e){console.error(e);$('mineShelves').innerHTML='<div class="row" style="display:block"><b>화면을 그리다 문제가 생겼습니다</b><span>설정에서 개인 자료를 지운 뒤 다시 불러와 보세요.</span></div>'}};
// ── 오늘의 문장: 저자의 말(개인 자료) + 고전 명문장(공개) + 내가 담은 문장
const allQuotes=()=>[...(priv&&priv.quotes||[]).map(q=>({...q,kind:'저자의 말'})),...(cat.quotes||[]).map(q=>({...q,kind:'고전'})),...(scraps.books||[]).flatMap(sb=>(sb.quotes||[]).map(q=>({text:q.text,src:sb.title+(sb.author?' · '+sb.author:''),book:'s-'+sb.id,kind:'내가 담은 문장'})))];
const drawQuote=()=>{const qs=allQuotes();if(!qs.length){$('quote').innerHTML='<p class="qt" style="font-size:.8rem">책을 읽다 마음에 든 문장을 담으면, 여기에 날마다 한 문장씩 떠오릅니다.</p><p class="qs">세상의 책 → 사진으로 책 담기에서 "홈에 띄울 문장"을 적어 보세요.</p>';return}
 const d=new Date();const i=((d.getFullYear()*372+d.getMonth()*31+d.getDate())+qi)%qs.length;const q=qs[i];
 $('quote').innerHTML=`<p class="qt">“${esc(q.text)}”</p><p class="qs">${esc(q.kind)}${q.src?' · '+esc(q.src):''}</p><div class="qa">${qs.length>1?'<button id="qnext">다른 문장</button>':''}${q.book&&books.find(b=>b.id===q.book)?`<button data-id="${esc(q.book)}">책 펼치기</button>`:''}</div>`};
document.addEventListener('click',e=>{if(e.target.closest('#qnext')){qi++;drawQuote()}});
let libF='all';
const drawLib=()=>{const fav=books.filter(b=>isFav(b.id)),rec=store.get('rec',[]).map(id=>books.find(b=>b.id===id)).filter(Boolean),reading=rec.filter(b=>isSeen(b.id)&&!isDone(b.id)),done=rec.filter(b=>isDone(b.id)).concat(books.filter(b=>isDone(b.id)&&!rec.includes(b)));
 const sec=(t,l,e)=>`<h2>${t} <span style="font-size:.6em;color:var(--mute);font-family:'Noto Sans KR'">${l.length}</span></h2>`+(l.length?`<div class="list">${l.map(li).join('')}</div>`:`<p class="quiet">${e}</p>`);
 const S1=sec('즐겨찾기',fav,'책을 읽다가 위쪽의 ☆를 누르면 여기에 모입니다.'),S2=sec('읽고 있는 책',reading,'펼친 책이 여기에 쌓입니다.'),S3=sec('다 읽은 책',done,'마지막 장을 끝까지 읽으면 여기로 옮겨집니다.');
 $('libBody').innerHTML=libF==='fav'?S1:libF==='reading'?S2:libF==='done'?S3:S1+S2+S3;
 document.querySelectorAll('#libChips button').forEach(b=>b.classList.toggle('on',b.dataset.f===libF))};
$('libChips').onclick=e=>{const b=e.target.closest('[data-f]');if(b){libF=b.dataset.f;drawLib()}};
const drawBooks=()=>{const q=$('bq').value.trim().toLowerCase();const rs=(cat.rows||[]).filter(r=>!q||(r.title+r.author).toLowerCase().includes(q));$('bookList').innerHTML=rs.length?rs.map(r=>`<div class="card"><span class="n">${esc(r.n)}</span><b>${esc(r.title)}</b><span>${esc(r.author)}</span><span>${esc([r.pub,r.year].filter(x=>x&&x!=='미확인').join(' · ')||'출판 정보 미확인')}</span>${r.link?`<a href="${esc(r.link)}" target="_blank" rel="noopener">소개 보기 ↗</a>`:''}</div>`).join(''):'<p class="quiet">찾는 책이 없습니다.</p>'};
const refresh=()=>document.querySelectorAll('.book').forEach(el=>{const b=books.find(x=>x.id===el.dataset.id);if(!b)return;const p=pctOf(b);el.querySelector('.pc').textContent=store.get('seen:'+b.id,0)?p+'%':'';el.querySelector('.pb i').style.width=p+'%'});

// ── 화면 이동과 뒤로가기 (층: 시트 → 읽기 → 탭)
const setView=v=>{view=v;document.querySelectorAll('.view').forEach(s=>s.classList.toggle('on',s.id==='v-'+v));const tab=v==='refs'?'mv':v;document.querySelectorAll('.tabs button').forEach(b=>b.classList.toggle('on',b.dataset.v===tab));$('vt').textContent=titles[v];const sub=v==='refs'||v==='set';$('vback').hidden=!sub;$('vlogo').hidden=sub;$('setb').hidden=v==='set';scrollTo(0,0);if(v==='search')setTimeout(()=>$('q').focus(),50)};
const go=v=>{if(v===view)return;if(v==='home'){if(history.state&&history.state.t)history.back();else setView('home');return}if(history.state&&history.state.t)history.replaceState({t:v},'');else history.pushState({t:v},'');setView(v)};
const openSheet=id=>{$(id).classList.add('on');history.pushState({s:id,r:cur&&cur.id,t:history.state&&history.state.t},'')};
const closeSheetUI=()=>document.querySelectorAll('.sheet.on').forEach(s=>s.classList.remove('on'));
addEventListener('popstate',e=>{const st=e.state||{};if($('scan').classList.contains('on')&&!st.sc){closeScanUI();setView(st.t||'home');return}if(document.querySelector('.sheet.on')&&!st.s){closeSheetUI();return}if(cur&&!st.r){closeReaderUI();}if(!cur&&st.r){openBook(st.r,null,true);return}setView(st.t||'home')});

// ── 읽기
let tipShown=store.get('tip',0);
const applyView=()=>{$('page').style.setProperty('--z',S.z);$('page').style.setProperty('--lh',S.lh);$('rd').dataset.paper=S.paper;$('zv').textContent=(12.5*S.z).toFixed(1).replace(/\.0$/,'')+'pt';document.querySelectorAll('#lhs .o').forEach(b=>b.classList.toggle('on',+b.dataset.lh===S.lh));document.querySelectorAll('#papers .o').forEach(b=>b.classList.toggle('on',b.dataset.p===S.paper));store.set('view',S);store.set('z',S.z)};
const show=(restore)=>{const b=cur,c=b.ch[ci];$('ttl').textContent=b.title;applyView();
 $('page').innerHTML=`<p class="ch">${ci+1} / ${b.ch.length}장</p>`+(ci===0&&b.meta?`<h1>${esc(b.title)}</h1><p style="font-size:.8em;opacity:.75">${esc(b.meta.author)}${b.meta.note?' · '+esc(b.meta.note):''}${b.meta.source?`<br><a href="${esc(b.meta.source)}" target="_blank" rel="noopener">원문 출처</a>`:''}</p><hr>`:'')+render(c);
 const nx=b.ch[ci+1];$('endc').innerHTML=nx?`<button id="nx"><small>다음 장</small><span>${esc(short(nx.t))}</span></button>${ci>0?'<button class="ghost" id="pv">이전 장</button>':''}`:`<p class="done">다 읽었어요</p><button class="ghost" id="again">처음부터 다시 읽기</button><button class="ghost" id="tohome">서재로 돌아가기</button>${ci>0?'<button class="ghost" id="pv">이전 장</button>':''}`;
 $('pgi').style.width=((ci+1)/b.ch.length*100)+'%';$('pn').textContent=`${ci+1}/${b.ch.length}`;
 store.set('p:'+b.id,ci);store.set('n:'+b.id,b.ch.length);store.set('seen:'+b.id,1);store.set('last',b.id);addRecent(b.id);$('favb').textContent=isFav(b.id)?'★':'☆';$('favb').setAttribute('aria-pressed',isFav(b.id));
 const rb=$('rbody');if(restore){requestAnimationFrame(()=>{rb.scrollTop=store.get('f:'+b.id,0)*(rb.scrollHeight-rb.clientHeight)})}else{rb.scrollTop=0;store.set('f:'+b.id,0)}
 if(!nx)requestAnimationFrame(()=>{if(rb.scrollHeight<=rb.clientHeight+4)markDone()});
};
const fetchText=async b=>{const r=await fetch('texts/'+encodeURIComponent(b.meta.file));if(!r.ok)throw new Error(r.status);return splitTxt(await r.text())};
const openBook=async(id,c,fromPop)=>{const b=books.find(x=>x.id===id);if(!b)return;$('rd').classList.add('on');$('rd').classList.remove('hb');document.body.style.overflow='hidden';cur=b;
 if(!fromPop)history.pushState({r:id,t:history.state&&history.state.t},'');
 if(!b.ch){$('ttl').textContent=b.title;$('page').innerHTML='<p>불러오는 중…</p>';$('endc').innerHTML='';try{b.ch=await fetchText(b)}catch(e){$('page').innerHTML='<p>원문을 불러오지 못했습니다. 인터넷에 연결된 뒤 다시 시도해 주세요. 읽던 위치는 그대로 남아 있습니다.</p>';$('endc').innerHTML='<button id="retry"><small>다시 시도</small><span>원문 불러오기</span></button>';return}}
 if(cur!==b)return;ci=c!=null?c:store.get('p:'+id,0);if(ci>=b.ch.length)ci=0;show(c==null);
 if(!tipShown){tipShown=1;store.set('tip',1);tip('본문 가운데를 누르면 메뉴가 숨고, 다시 누르면 나타납니다. 좌우로 밀면 장이 넘어갑니다.')}};
const closeReaderUI=()=>{cur=null;closeSheetUI();$('rd').classList.remove('on');document.body.style.overflow='';draw()};
const closeReader=()=>{if(history.state&&history.state.r)history.back();else closeReaderUI()};
const tip=m=>{document.querySelectorAll('.tip').forEach(x=>x.remove());const d=document.createElement('div');d.className='tip';d.textContent=m;document.body.appendChild(d);setTimeout(()=>d.remove(),4200)};
let st=null;$('rbody').addEventListener('scroll',()=>{if(!cur||!cur.ch)return;clearTimeout(st);st=setTimeout(()=>{const rb=$('rbody'),m=rb.scrollHeight-rb.clientHeight;const f=m>0?Math.min(1,rb.scrollTop/m):1;store.set('f:'+cur.id,f);if(ci===cur.ch.length-1&&f>=0.9)markDone()},250)},{passive:true});
$('rd').addEventListener('click',e=>{if(!cur)return;const t=e.target;
 const a=t.closest('a[data-local]');if(a){e.preventDefault();const key=(a.dataset.local.split('/').pop()||'').replace(/\.md$/,'').replace(/^\d+_?/,'').replace(/_/g,'');const hit=books.find(b=>b.title.replace(/\s/g,'').includes(key));if(hit&&key)openBook(hit.id,0);else tip('이 서재에 없는 문서입니다.');return}
 if(t.closest('#nx')){ci++;show();return}if(t.closest('#pv')){ci--;show();return}if(t.closest('#again')){ci=0;show();return}if(t.closest('#tohome')){closeReader();return}
 if(t.closest('#retry')){openBook(cur.id,null,true);return}
 if(t.closest('button,a,input,label,.rtop,.rbot'))return;if(getSelection().toString())return;
 const r=$('rbody').getBoundingClientRect();if(e.clientX>r.left+r.width*.25&&e.clientX<r.right-r.width*.25)$('rd').classList.toggle('hb')});
$('back').onclick=closeReader;
$('favb').onclick=()=>{if(!cur)return;const v=!isFav(cur.id);store.set('fav:'+cur.id,v?1:0);$('favb').textContent=v?'★':'☆';$('favb').setAttribute('aria-pressed',v);tip(v?'서재의 즐겨찾기에 넣었습니다.':'즐겨찾기에서 뺐습니다.')};
$('tocb').onclick=()=>{$('toct').textContent=cur.title;$('tocl').innerHTML=cur.ch.map((c,i)=>`<button class="it${i===ci?' cur':''}" data-i="${i}">${/^\s*\d/.test(c.t)?'':(i+1)+'. '}${esc(c.t)}</button>`).join('');openSheet('toc')};
$('aab').onclick=()=>{applyView();openSheet('aa')};
document.querySelectorAll('.sheet').forEach(sh=>sh.addEventListener('click',e=>{const it=e.target.closest('.it');if(it){ci=+it.dataset.i;history.back();setTimeout(()=>show(),0);return}if(e.target===sh||e.target.closest('[data-close]'))history.back()}));
$('zp').onclick=()=>{S.z=Math.min(1.6,+(S.z+.1).toFixed(2));applyView()};$('zm').onclick=()=>{S.z=Math.max(.8,+(S.z-.1).toFixed(2));applyView()};
$('lhs').onclick=e=>{const b=e.target.closest('[data-lh]');if(b){S.lh=+b.dataset.lh;applyView()}};
$('papers').onclick=e=>{const b=e.target.closest('[data-p]');if(b){S.paper=b.dataset.p;applyView()}};
document.addEventListener('keydown',e=>{if(!cur||!cur.ch)return;if(e.key==='ArrowRight'&&ci<cur.ch.length-1){ci++;show()}if(e.key==='ArrowLeft'&&ci>0){ci--;show()}});
let tx=null,ty=null;$('rbody').addEventListener('touchstart',e=>{tx=e.touches[0].clientX;ty=e.touches[0].clientY},{passive:true});$('rbody').addEventListener('touchend',e=>{if(tx==null||!cur||!cur.ch)return;const dx=e.changedTouches[0].clientX-tx,dy=e.changedTouches[0].clientY-ty;tx=null;if(Math.abs(dx)>70&&Math.abs(dx)>Math.abs(dy)*1.5&&!getSelection().toString()){if(dx<0&&ci<cur.ch.length-1){ci++;show()}else if(dx>0&&ci>0){ci--;show()}}});

// ── 홈 화면의 버튼들
document.addEventListener('click',e=>{if(e.target.closest('#rd,.sheet,dialog'))return;const t=e.target.closest('[data-id]');if(t){openBook(t.dataset.id,t.dataset.c!=null?+t.dataset.c:null);return}const g=e.target.closest('[data-go]');if(g){go(g.dataset.go);return}const tb=e.target.closest('.tabs button');if(tb)go(tb.dataset.v)});
$('vback').onclick=()=>go(view==='refs'?'mv':'home');
$('setb').onclick=()=>go('set');
$('bq').addEventListener('input',drawBooks);
$('q').addEventListener('input',()=>{const q=$('q').value.trim();if(q.length<2){$('hits').innerHTML='';return}const ql=q.toLowerCase(),out=[];books.forEach(b=>(b.ch||[]).forEach((c,i)=>{const txt=(c.md??c.txt).replace(/[#*|`>\-]/g,' ').replace(/\s+/g,' ');const k=txt.toLowerCase().indexOf(ql);if(k>=0)out.push({b,i,c,s:txt.slice(Math.max(0,k-40),k+q.length+60)})}));(cat.rows||[]).forEach(r=>{if((r.title+r.author).toLowerCase().includes(ql))out.push({row:r})});const re=new RegExp(esc(q).replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'gi');const mk=s=>esc(s).replace(re,m=>`<mark>${m}</mark>`);const unopened=books.filter(b=>b.meta&&!b.ch).length;$('hits').innerHTML=(out.length?`<p class="sub" style="margin:0 0 6px">찾은 곳 ${out.length}개</p>`+out.slice(0,80).map(o=>o.row?`<div class="hit"><b>참고 도서 · ${mk(o.row.title)}</b><span>${esc(o.row.author)}</span></div>`:`<button class="hit" data-id="${esc(o.b.id)}" data-c="${o.i}"><b>${esc(o.b.title)} · ${esc(short(o.c.t))}</b><span>…${mk(o.s)}…</span></button>`).join(''):'<p class="quiet">찾은 곳이 없습니다.</p>')+(unopened?`<p class="note">아직 펼치지 않은 고전 ${unopened}권은 본문 검색에서 빠집니다.</p>`:'')});
$('pf').addEventListener('change',async()=>{const f=$('pf').files[0];$('pf').value='';if(!f)return;let j=null;try{j=checkPriv(JSON.parse(await f.text()))}catch(e){}
 if(!j){$('privst').textContent='서재 개인 자료 파일이 아닙니다. 드라이브의 "서재_개인자료.json"을 골라 주세요. (기존 자료는 그대로 있습니다)';return}
 const old=priv;priv=j;build();draw();if(!$('mineShelves').querySelector('.book')){priv=old;build();draw();$('privst').textContent='파일을 읽지 못했습니다. 기존 자료는 그대로 있습니다.';return}
 await idb.set('priv',j);setView('home');history.replaceState({},'');if(j.skipped)tip(`${j.books.length+j.skipped}편 중 ${j.skipped}편은 형식이 맞지 않아 건너뛰었습니다.`)});
$('pclear').onclick=()=>{$('dlgt').textContent='이 기기에 저장된 개인 자료를 지울까요? 드라이브의 원본 파일은 그대로 남습니다.';$('dlg').showModal()};
$('dlgno').onclick=()=>$('dlg').close();
$('dlgok').onclick=async()=>{$('dlg').close();await idb.del('priv');priv=null;build();draw()};

// ── 사진으로 책 담기 (글자 인식은 기기 안에서)
let ocrW=null,pending=[];
const loadOCR=()=>new Promise((ok,no)=>{if(window.Tesseract)return ok();const sc=document.createElement('script');sc.src='lib/ocr/tesseract.min.js';sc.onload=ok;sc.onerror=no;document.head.appendChild(sc)});
const getWorker=async onp=>{await loadOCR();if(!ocrW)ocrW=await Tesseract.createWorker('kor+eng',1,{workerPath:'lib/ocr/worker.min.js',corePath:'lib/ocr',langPath:'lib/ocr/lang',gzip:true,logger:m=>onp&&onp(m)});return ocrW};
const shrink=f=>new Promise((ok,no)=>{const u=URL.createObjectURL(f),im=new Image();im.onload=()=>{const k=Math.min(1,2200/Math.max(im.width,im.height)),c=document.createElement('canvas');c.width=Math.round(im.width*k);c.height=Math.round(im.height*k);c.getContext('2d').drawImage(im,0,0,c.width,c.height);ok({canvas:c,url:u})};im.onerror=no;im.src=u});
const H=/[\uAC00-\uD7A3]/;
const joinLines=ls=>ls.reduce((o,l)=>!o?l:(H.test(o.slice(-1))&&H.test(l[0])?o+l:o+' '+l),'');
const tidy=r=>{let label='';const paras=(r.paragraphs&&r.paragraphs.length?r.paragraphs.map(p=>p.text):[r.text||'']).map(p=>p.replace(/\r/g,'').split('\n').map(l=>l.trim()).filter(l=>{if(/^[\-—–~\s]*\d{1,4}[\-—–~\s]*$/.test(l)){label=label||l.replace(/[^\d]/g,'')+'쪽';return false}return !!l})).filter(ls=>ls.length).map(joinLines);return {text:paras.join('\n\n'),label}};
const scanOpts=()=>{$('sbook').innerHTML=(scraps.books||[]).map(b=>`<option value="${esc(b.id)}">${esc(b.title)}</option>`).join('')+'<option value="">+ 새 책</option>';$('sbook').value=scraps.books.length?scraps.books[0].id:'';$('snew').hidden=!!$('sbook').value};
const drawPending=()=>{$('spages').innerHTML=pending.map((p,i)=>`<div class="pgc"><img src="${p.url}" alt="${i+1}번째 사진"><div class="prog2"><i style="width:${Math.round(p.prog*100)}%"></i></div><p class="quiet">${esc(p.state)}</p>${p.text!=null?`<label class="f" for="pt${i}">인식된 글 (고칠 수 있어요)</label><textarea id="pt${i}" data-i="${i}">${esc(p.text)}</textarea>`:''}<button class="btn ghost" data-del="${i}" style="margin-top:8px">이 사진 빼기</button></div>`).join('');$('ssave').hidden=!pending.some(p=>p.text!=null)};
const addPhotos=async files=>{for(const f of files){let item;try{const {canvas,url}=await shrink(f);item={url,canvas,prog:0,state:'글자를 읽는 중…',text:null};pending.push(item);drawPending()}catch(e){tip('사진을 열지 못했습니다.');continue}
 try{const w=await getWorker(m=>{if(m.status==='recognizing text'){item.prog=m.progress;item.state='글자를 읽는 중… '+Math.round(m.progress*100)+'%'}else{item.state=m.status==='loading language traineddata'?'인식 엔진을 준비하는 중… (처음 한 번)':'준비 중…'}const el=$('spages').children[pending.indexOf(item)];if(el){el.querySelector('.prog2 i').style.width=Math.round(item.prog*100)+'%';el.querySelector('p.quiet').textContent=item.state}});
  const r=await w.recognize(item.canvas);const td=tidy(r.data);item.text=td.text;item.label=td.label;item.prog=1;item.state=item.text?'다 읽었습니다. 틀린 곳을 고쳐 주세요.':'글자를 찾지 못했습니다. 더 밝게, 반듯하게 찍어 보세요.';if(!item.text)item.text=''}
 catch(e){console.error(e);item.state='인식 엔진을 불러오지 못했습니다. 인터넷에 연결된 상태에서 처음 한 번 실행해 주세요.';item.text=''}
 drawPending()}};
$('spages').addEventListener('input',e=>{const t=e.target.closest('textarea[data-i]');if(t)pending[+t.dataset.i].text=t.value});
$('spages').addEventListener('click',e=>{const d=e.target.closest('[data-del]');if(d){pending.splice(+d.dataset.del,1);drawPending()}});
$('sbook').onchange=()=>{$('snew').hidden=!!$('sbook').value};
$('scam').onchange=()=>{const f=[...$('scam').files];$('scam').value='';addPhotos(f)};
$('spick').onchange=()=>{const f=[...$('spick').files];$('spick').value='';addPhotos(f)};
const openScan=()=>{pending=[];drawPending();$('squote').value='';scanOpts();$('scan').classList.add('on');document.body.style.overflow='hidden';history.pushState({sc:1,t:history.state&&history.state.t},'')};
const closeScanUI=()=>{$('scan').classList.remove('on');document.body.style.overflow=''};
$('scanb').onclick=openScan;$('scanx').onclick=()=>history.back();
$('ssaveb').onclick=async()=>{const pages=pending.filter(p=>p.text&&p.text.trim()).map(p=>({text:p.text.trim(),label:p.label||'',at:Date.now()}));if(!pages.length){tip('저장할 글이 없습니다.');return}
 let sb=scraps.books.find(b=>b.id===$('sbook').value);if(!sb){const t=$('stitle').value.trim();if(!t){tip('책 제목을 적어 주세요.');$('stitle').focus();return}sb={id:String(Date.now()),title:t,author:$('sauth').value.trim(),pages:[],quotes:[]};scraps.books.unshift(sb)}
 sb.pages.push(...pages);const q=$('squote').value.trim();if(q)sb.quotes.push({text:q});
 await idb.set('scraps',scraps);build();draw();pending=[];history.back();tip(`「${sb.title}」에 ${pages.length}쪽을 담았습니다.`)};

// 별
{const s=$('stars');let h='',r=7;const n=()=>(r=(r*9301+49297)%233280)/233280;for(let i=0;i<46;i++){const x=n()*100,y=n()*100,zz=.4+n()*1.3;h+=`<circle cx="${x}%" cy="${y}%" r="${zz}" fill="#fff" opacity="${.2+zz/3}"/>`}s.innerHTML=h}
(async()=>{try{const r=await fetch('data/catalog.json',{cache:'no-cache'});if(r.ok)cat=await r.json()}catch(e){}
 const sv=await idb.get('scraps');if(sv&&Array.isArray(sv.books))scraps={books:sv.books.filter(b=>b&&typeof b.title==='string'&&Array.isArray(b.pages)).map(b=>({...b,quotes:Array.isArray(b.quotes)?b.quotes:[]}))};
 const saved=checkPriv(await idb.get('priv'));if(saved)priv=saved;else if(await idb.get('priv'))await idb.del('priv');
 build();draw();history.replaceState({},'');
})();
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
try{navigator.storage&&navigator.storage.persist&&navigator.storage.persist()}catch(e){}
}
