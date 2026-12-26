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
const SHELF_CV={'주제노트':['_note','#f4efe4'],'도서카드':['_card','#2e1f08'],'도서 목록':['_list','#f4efe4'],'메모':['_memo','#12281c']};
const WORLD_CATS=['시','단편소설','장편소설','동화','수필·기록','신소설','고전소설','역사','동양 고전','서양 고전'];
const titles={home:'별서재',mv:'멀티버스',refs:'참고 도서',world:'세상의 책',lib:'서재',search:'찾기',set:'설정'};
let books=[],cat={classics:[],rows:[],bookCount:0},priv=null,scraps={books:[]},qi=0,cur=null,ci=0,view='home';
let S=Object.assign({z:store.get('z',1),lh:1.85,paper:'cream'},store.get('view',{}));

// ── 개인 자료 검사: 올바른 책만 남김
const checkPriv=j=>{if(!j||typeof j!=='object'||!Array.isArray(j.books))return null;const ok=j.books.filter(b=>b&&typeof b==='object'&&typeof b.title==='string'&&typeof b.md==='string'&&b.md.trim().length>0).map(b=>({shelf:typeof b.shelf==='string'?b.shelf:'자료',kind:typeof b.kind==='string'?b.kind:'',title:b.title,md:b.md}));if(!ok.length)return null;const qs=Array.isArray(j.quotes)?j.quotes.filter(q=>q&&typeof q.text==='string'&&q.text.trim()).map(q=>({text:q.text,src:typeof q.src==='string'?q.src:''})):[];return {built:typeof j.built==='string'?j.built:'',books:ok,quotes:qs,skipped:j.books.length-ok.length}};

// ── 장 나누기: ## 기준, 짧은 첫 덩어리(500자 미만)는 다음 장에 합침
const splitMd=(md,title)=>{const parts=md.split(/\n(?=## )/).filter(p=>p.trim());let ch=parts.map((p,j)=>{const m=p.match(/^##\s+(.+)/m);const t=(j===0?((p.match(/^#\s+(.+)/m)||[,'들어가며'])[1]):(m?m[1]:'계속')).replace(/[*`]/g,'');return {t,md:p}});if(ch.length>1&&ch[0].md.replace(/\s/g,'').length<500){ch[1]={t:ch[0].t,md:ch[0].md+'\n\n'+ch[1].md};ch.shift()}return ch.length?ch:[{t:title,md}]};
const splitTxt=(txt,size=8000)=>{if(txt.startsWith('#별서재')){const s=txt.split(/\n\n\n/).slice(1).filter(x=>x.trim());return s.map(x=>{const k=x.indexOf('\n'),t=(k<0?x:x.slice(0,k)).trim();return s.length>1?{t,txt:x.trim(),h:1}:{t:'본문',txt:x.slice(k+1).trim()}})}const secs=txt.split(/\n[ \t]*\n[ \t]*\n+/).map(x=>x.replace(/^\s+|\s+$/g,'')).filter(Boolean);if(secs.length>=3&&secs.every(x=>x.split('\n')[0].trim().length<=40&&x.length<=size*2))return secs.map(x=>({t:x.split('\n')[0].trim(),txt:x,h:1}));const ch=[];let i=0,n=1;while(i<txt.length){let e=Math.min(txt.length,i+size);if(e<txt.length){const k=txt.lastIndexOf('\n\n',e);if(k>i+size/2)e=k}ch.push({t:n+'부',txt:txt.slice(i,e)});i=e;n++}return ch};
const short=t=>t.replace(/^\s*\d+[.)]\s*/,'');
const render=c=>{if(c.txt!=null){const ps=c.txt.trim().split(/\n\s*\n/);let h='';if(c.h){const f=ps.shift().split('\n');h=`<h2>${esc(f.shift())}</h2>`;if(f.length)ps.unshift(f.join('\n'))}return h+ps.map(p=>`<p class="tp">${esc(p.replace(/^\n+|\s+$/g,''))}</p>`).join('')}const t=document.createElement('div');t.innerHTML=DOMPurify.sanitize(marked.parse(c.md));
 t.querySelectorAll('table').forEach(tb=>{const hs=[...tb.querySelectorAll('thead th')].map(h=>h.textContent.trim());const cells=[...tb.querySelectorAll('td')];if(cells.some(td=>td.textContent.trim().length>12))tb.classList.add('st');tb.querySelectorAll('tbody tr').forEach(tr=>[...tr.children].forEach((td,i)=>td.setAttribute('data-l',hs[i]||'')))});
 t.querySelectorAll('a').forEach(a=>{const h=a.getAttribute('href')||'';if(/^https?:/i.test(h)){a.target='_blank';a.rel='noopener'}else{a.setAttribute('data-local',h);a.setAttribute('href','#')}});return t.innerHTML};

const isFav=id=>!!store.get('fav:'+id,0),isDone=id=>!!store.get('done:'+id,0),isSeen=id=>!!store.get('seen:'+id,0);
const addRecent=id=>{const r=store.get('rec',[]).filter(x=>x!==id);r.unshift(id);store.set('rec',r.slice(0,30))};
const markDone=()=>{if(cur&&!isDone(cur.id)){store.set('done:'+cur.id,1);tip('다 읽은 책으로 옮겼습니다.')}};
const img=b=>b.cv?`<img src="covers/${esc(b.cv)}.svg" alt="" loading="lazy" decoding="async" onerror="this.remove()">`:'';
// 표지 꾸밈새: 분류에 따라 실제 책처럼 다른 판형을 쓴다. 같은 책은 늘 같은 표지가 나온다
const hash=t=>{let h=7;for(const c of t)h=(h*31+c.codePointAt(0))>>>0;return h};
const LAY={'장편소설':['a','a2','b'],'단편소설':['b','c','a','a2'],'시':['p','p2'],'고전소설':['o'],'신소설':['n'],'역사':['h'],'수필·기록':['e','e2'],'동화':['k'],'희곡':['d']};
const layOf=b=>{if(b.sb)return 'b';const m=b.meta;if(!m)return 'e';if(/요즘 말/.test(b.title))return 'a2';const L=LAY[b.cat]||['b','a'];return L[hash(b.title+(b.by||''))%L.length]};
const yearOf=b=>b.meta&&b.meta.year||'';
const cover=b=>{const L=layOf(b),y=yearOf(b),m=b.title.match(/^(.+?)\s*\((.+)\)$/),t=m?m[1]:b.title,sub=m?m[2]:'',tn=b.meta&&b.meta.tone||['#2c5a3f','#14291d'],by=b.by&&b.by!=='지은이 모름'?b.by:'';const n=t.length,w=Math.max(...t.split(' ').map(x=>x.length));
 return `<button class="book l-${L}${n>9||w>5?' s2':n>6||w>4?' s1':''}" style="--i:${b.ink||'#f4efe4'};--c:${tn[0]};--d:${tn[1]};--v:${hash(t)%5}" data-v="${hash(t)%5}" data-id="${esc(b.id)}" aria-label="${esc([b.title,b.by,y].filter(Boolean).join(', '))}"><span class="ar">${img(b)}</span><span class="fr"></span><span class="tx"><span class="t">${esc(t)}</span>${sub?`<span class="u">${esc(sub)}</span>`:''}${by||(!b.meta&&!sub)?`<span class="k">${esc(by||b.kind||'')}</span>`:''}</span><span class="ft"><span class="y">${esc(y||(b.meta?'':'집필 자료'))}</span><span class="em">별서재</span></span>${isFav(b.id)?'<span class="fv" aria-label="즐겨찾기">★</span>':''}<span class="pb z"><i></i></span><span class="pc"></span></button>`};
const li=b=>{const p=pctOf(b);return `<button class="li" data-id="${esc(b.id)}"><span class="cv">${img(b)}</span><span class="g"><span class="s">${esc(b.shelf==='priv'||b.shelf==='related'?'멀티버스':[b.by||b.kind||'세상의 책',yearOf(b)].filter(Boolean).join(' · '))}</span><b>${esc(b.title)}</b>${isSeen(b.id)&&!isDone(b.id)?`<span class="pb"><i style="width:${p}%"></i></span>`:''}</span><span class="pn">${isDone(b.id)?'다 읽음':isSeen(b.id)?p+'%':isFav(b.id)?'★':''}</span></button>`};
const pctOf=b=>{const id=b.id;if(!store.get('seen:'+id,0))return 0;const n=store.get('n:'+id,b.ch?b.ch.length:1),p=store.get('p:'+id,0),f=store.get('f:'+id,0);return Math.min(100,Math.round((p+f)/n*100))};

// ── 책 목록 만들기 (자료가 바뀔 때만; 열어 둔 고전의 장은 유지)
const build=()=>{const keep={};books.forEach(b=>{if(b.ch&&b.meta)keep[b.id]=b.ch});books=[];
 (cat.classics||[]).forEach(c=>{const id='c-'+c.id;books.push({id,shelf:c.scope==='mine'?'related':'world',cat:c.category||'기타',kind:c.lang,title:c.title,by:(c.author||'').replace(/\s*\(.*$/,''),meta:c,cv:c.cover||'_etc',ink:c.ink,ch:keep[id]||null})});
 (scraps.books||[]).forEach(sb=>books.push({id:'s-'+sb.id,shelf:'scrap',cat:'내가 담은 책',kind:'사진으로 담은 책',title:sb.title,meta:{author:sb.author||'',note:'이 기기에만 저장',source:''},sb,ch:sb.pages.map((p,i)=>({t:p.label?p.label:(i+1)+'번째 사진',txt:p.text})),by:sb.author||'사진으로 담은 책',cv:'_scrap',ink:'#3a1714'}));
 if(priv)priv.books.forEach((b,i)=>books.push({id:'v-'+i,shelf:'priv',group:b.shelf,kind:b.kind,title:b.title,ch:splitMd(b.md,b.title),by:'',cv:(SHELF_CV[b.shelf]||SHELF_CV['주제노트'])[0],ink:(SHELF_CV[b.shelf]||SHELF_CV['주제노트'])[1]}))};

// ── 화면 그리기
let worldC='all';
const draw=()=>{try{
 const rel=books.filter(b=>b.shelf==='related'),wo=books.filter(b=>b.shelf==='world'),mi=books.filter(b=>b.shelf==='priv');
 const sc=books.filter(b=>b.shelf==='scrap');
 drawQuote();
 const groups=[...new Set(mi.map(b=>b.group))];
 $('mineShelves').innerHTML=(mi.length?groups.map(g=>`<h2>${esc(g)}</h2><div class="grid">${mi.filter(b=>b.group===g).map(cover).join('')}</div>`).join(''):`<button class="row" data-go="set"><span><b>개인 자료 불러오기</b><span>주제노트와 요약 목록은 드라이브의 파일을 불러와야 보입니다</span></span><span class="ar">›</span></button>`)
  +(rel.length?`<h2>관련 고전</h2><div class="grid">${rel.map(cover).join('')}</div>`:'');
 $('refsTitle').textContent=`참고 도서 ${cat.bookCount||0}권`;
 const cats=[...WORLD_CATS,...new Set(wo.map(b=>b.cat).filter(c=>!WORLD_CATS.includes(c)))].filter(c=>wo.some(b=>b.cat===c));
 if(worldC!=='all'&&worldC!=='mine'&&!cats.includes(worldC))worldC='all';
 $('worldChips').innerHTML=[['all','전체 '+wo.length],...cats.map(c=>[c,c]),['mine','내가 담은 책']].map(([k,t])=>`<button data-w="${esc(k)}" class="${worldC===k?'on':''}">${esc(t)}</button>`).join('');
 const shelf=(t,l,k)=>`<div class="sh"><h2>${esc(t)} <small>${l.length}권</small></h2>${l.length>3?`<button data-w="${esc(k)}">모두 보기</button>`:''}</div><div class="shelf"><div class="rowx">${l.slice(0,14).map(cover).join('')}</div><div class="wood"></div></div>`;
 const mine=sc.length?`<div class="grid">${sc.map(cover).join('')}</div>`:`<p class="quiet">책 페이지를 찍으면 글자를 읽어 여기에 꽂아 둡니다. 담은 책은 이 기기에만 저장됩니다.</p>`;
 $('worldShelves').innerHTML=worldC==='all'?(sc.length?shelf('내가 담은 책',sc,'mine'):'')+cats.map(c=>shelf(c,wo.filter(b=>b.cat===c),c)).join(''):worldC==='mine'?`<h2>내가 담은 책 <small>이 기기에만 저장</small></h2>${mine}`:`<h2>${esc(worldC)} <small>${wo.filter(b=>b.cat===worldC).length}권</small></h2><div class="grid">${wo.filter(b=>b.cat===worldC).map(cover).join('')}</div>`;
 $('privst').textContent=priv?`이 기기에 ${mi.length}편이 있습니다 (자료 날짜 ${priv.built||'미상'}). 새 파일을 고르면 바뀝니다.`:'드라이브에 둔 개인 자료 파일을 불러오면 주제노트와 요약 목록이 내 책에 보입니다.';
 $('built').textContent='서재 갱신: '+(cat.built||'');
 const rec=store.get('rec',[]).map(id=>books.find(b=>b.id===id)).filter(b=>b&&isSeen(b.id)&&!isDone(b.id));
 const rMv=rec.filter(b=>b.shelf==='priv'||b.shelf==='related'),rWo=rec.filter(b=>b.shelf==='world'||b.shelf==='scrap');
 const pick=wo.length?[...Array(Math.min(8,wo.length))].map((_,i)=>wo[(dayNo()*7+i*Math.max(1,Math.floor(wo.length/8)))%wo.length]).filter((b,i,l)=>l.indexOf(b)===i):[];
 $('homeBody').innerHTML=`<h2>읽고 있는 멀티버스</h2>`+(rMv.length?`<div class="list">${rMv.slice(0,3).map(li).join('')}</div>`:`<button class="row" data-go="mv"><span><b>멀티버스 자료 둘러보기</b><span>집필 자료 ${mi.length}편, 참고 도서 ${cat.bookCount||0}권</span></span><span class="ar">›</span></button>`)
  +`<h2>읽고 있는 세상의 책</h2>`+(rWo.length?`<div class="list">${rWo.slice(0,3).map(li).join('')}</div>`:`<button class="row" data-go="world"><span><b>세상의 책 둘러보기</b><span>${wo.length}권이 꽂혀 있습니다</span></span><span class="ar">›</span></button>`)
  +(pick.length?`<div class="sh"><h2>오늘 꺼내 볼 책</h2></div><div class="shelf"><div class="rowx">${pick.map(cover).join('')}</div><div class="wood"></div></div>`:'');
 drawLib();drawBooks();refresh();
}catch(e){console.error(e);$('mineShelves').innerHTML='<div class="row" style="display:block"><b>화면을 그리다 문제가 생겼습니다</b><span>설정에서 개인 자료를 지운 뒤 다시 불러와 보세요.</span></div>'}};
const dayNo=()=>{const d=new Date();return d.getFullYear()*372+d.getMonth()*31+d.getDate()};
// ── 오늘의 문장: 저자의 말(개인 자료) + 고전 명문장(공개) + 내가 담은 문장
const allQuotes=()=>[...(priv&&priv.quotes||[]).map(q=>({...q,kind:'저자의 말'})),...(cat.quotes||[]).map(q=>({...q,kind:'고전'})),...(scraps.books||[]).flatMap(sb=>(sb.quotes||[]).map(q=>({text:q.text,src:sb.title+(sb.author?' · '+sb.author:''),book:'s-'+sb.id,kind:'내가 담은 문장'})))];
const drawQuote=()=>{const qs=allQuotes();if(!qs.length){$('quote').innerHTML='<p class="qt m">책을 읽다 마음에 든 문장을 담으면 여기에 날마다 떠오릅니다.</p>';return}
 const q=qs[(dayNo()*5+qi)%qs.length],n=q.text.replace(/\s/g,'').length;
 $('quote').innerHTML=`<p class="qt${n>60?' l':n>26?' m':''}">${esc(q.text)}</p><div class="qa"><p class="qs">${esc(q.kind==='저자의 말'?'저자의 말':q.src||q.kind)}</p>${qs.length>1?'<button id="qnext">다른 문장</button>':''}${q.book&&books.find(b=>b.id===q.book)?`<button data-id="${esc(q.book)}">책 펼치기</button>`:''}</div>`};
document.addEventListener('click',e=>{if(e.target.closest('#qnext')){qi++;drawQuote()}const w=e.target.closest('[data-w]');if(w){worldC=w.dataset.w;draw();scrollTo(0,0);const on=$('worldChips').querySelector('.on');if(on)on.scrollIntoView({inline:'center',block:'nearest'})}});
let libF='all';
const drawLib=()=>{const fav=books.filter(b=>isFav(b.id)),rec=store.get('rec',[]).map(id=>books.find(b=>b.id===id)).filter(Boolean),reading=rec.filter(b=>isSeen(b.id)&&!isDone(b.id)),done=rec.filter(b=>isDone(b.id)).concat(books.filter(b=>isDone(b.id)&&!rec.includes(b)));
 const sec=(t,l,e)=>`<h2>${t} <small>${l.length}권</small></h2>`+(l.length?`<div class="list">${l.map(li).join('')}</div>`:`<p class="quiet">${e}</p>`);
 const S1=sec('즐겨찾기',fav,'책을 읽다가 위쪽의 ☆를 누르면 여기에 모입니다.'),S2=sec('읽고 있는 책',reading,'펼친 책이 여기에 쌓입니다.'),S3=sec('다 읽은 책',done,'마지막 장을 끝까지 읽으면 여기로 옮겨집니다.');
 $('libBody').innerHTML=libF==='fav'?S1:libF==='reading'?S2:libF==='done'?S3:S1+S2+S3;
 document.querySelectorAll('#libChips button').forEach(b=>b.classList.toggle('on',b.dataset.f===libF))};
$('libChips').onclick=e=>{const b=e.target.closest('[data-f]');if(b){libF=b.dataset.f;drawLib()}};
const drawBooks=()=>{const q=$('bq').value.trim().toLowerCase();const rs=(cat.rows||[]).filter(r=>!q||(r.title+r.author).toLowerCase().includes(q));$('bookList').innerHTML=rs.length?rs.map(r=>`<div class="card"><span class="n">${esc(r.n)}</span><b>${esc(r.title)}</b><span>${esc(r.author)}</span><span>${esc([r.pub,r.year].filter(x=>x&&x!=='미확인').join(' · ')||'출판 정보 미확인')}</span>${r.link?`<a href="${esc(r.link)}" target="_blank" rel="noopener">소개 보기 ↗</a>`:''}</div>`).join(''):'<p class="quiet">찾는 책이 없습니다.</p>'};
const refresh=()=>document.querySelectorAll('.book').forEach(el=>{const b=books.find(x=>x.id===el.dataset.id);if(!b)return;const p=pctOf(b);el.querySelector('.pb').classList.toggle('z',!isSeen(b.id));el.querySelector('.pb i').style.width=p+'%'});

// ── 화면 이동과 뒤로가기 (층: 시트 → 읽기 → 탭)
const setView=v=>{view=v;document.querySelectorAll('.view').forEach(s=>s.classList.toggle('on',s.id==='v-'+v));const tab=v==='refs'?'mv':v;document.querySelectorAll('.tabs button').forEach(b=>b.classList.toggle('on',b.dataset.v===tab));$('vt').textContent=titles[v];document.body.classList.toggle('home',v==='home');const sub=v==='refs'||v==='set';$('vback').hidden=!sub;$('vlogo').hidden=sub;$('setb').hidden=v==='set';scrollTo(0,0);if(v==='search')setTimeout(()=>$('q').focus(),50)};
const go=v=>{if(v===view)return;if(v==='home'){if(history.state&&history.state.t)history.back();else setView('home');return}if(history.state&&history.state.t)history.replaceState({t:v},'');else history.pushState({t:v},'');setView(v)};
const openSheet=id=>{$(id).classList.add('on');history.pushState({s:id,r:cur&&cur.id,t:history.state&&history.state.t},'')};
const closeSheetUI=()=>document.querySelectorAll('.sheet.on').forEach(s=>s.classList.remove('on'));
addEventListener('popstate',e=>{const st=e.state||{};if($('scan').classList.contains('on')&&!st.sc){closeScanUI();setView(st.t||'home');return}if(document.querySelector('.sheet.on')&&!st.s){closeSheetUI();return}if(cur&&!st.r){closeReaderUI();}if(!cur&&st.r){openBook(st.r,null,true);return}setView(st.t||'home')});

// ── 읽기 (전체 화면 쪽 넘김)
let tipShown=store.get('tip2',0),pg=0,np=1,stepW=0;
const FONTS={batang:'"Gowun Batang","Old Hangul",serif',myeongjo:'"Nanum Myeongjo","Old Hangul",serif',dodum:'"Gowun Dodum","Old Hangul",sans-serif',sys:'system-ui,-apple-system,"Apple SD Gothic Neo","Noto Sans KR","Old Hangul",sans-serif'};
S=Object.assign({font:'batang',mg:'m',al:'j',rate:1},S);
const applyView=()=>{const pe=$('page'),rd=$('rd');pe.style.setProperty('--z',S.z);pe.style.setProperty('--lh',S.lh);pe.style.fontFamily=FONTS[S.font]||FONTS.batang;rd.dataset.paper=S.paper;rd.dataset.mg=S.mg;rd.dataset.al=S.al;
 $('zv').textContent=(12.5*S.z).toFixed(1).replace(/\.0$/,'')+'pt';$('zr').value=S.z;
 document.querySelectorAll('#aa [data-k]').forEach(b=>b.classList.toggle('on',String(S[b.dataset.k])===b.dataset.v));$('ttsr').textContent=(+S.rate).toFixed(1)+'배';store.set('view',S);store.set('z',S.z)};
// 쪽 나누기: 본문을 화면 너비의 단(column)으로 흘리고, 한 단씩 옮겨 보여 준다
const measure=()=>{const rb=$('rbody'),pe=$('page'),cs=getComputedStyle(rb);const pl=parseFloat(cs.paddingLeft),pr=parseFloat(cs.paddingRight);const W=Math.max(120,rb.clientWidth-pl-pr);
 pe.style.width=W+'px';pe.style.columnWidth=W+'px';pe.style.columnGap=(pl+pr)+'px';stepW=W+pl+pr;
 const end=$('pend');np=end?Math.max(1,Math.floor((end.getBoundingClientRect().left-pe.getBoundingClientRect().left+1)/stepW)+1):1};
window.__rd=()=>({np,pg,ci,n:cur&&cur.ch?cur.ch.length:0,tts:tts.on});
const chFrac=()=>np>1?(pg+1)/np:1;
const paint=anim=>{const pe=$('page');pe.classList.toggle('anim',!!anim);pe.style.transform=`translateX(${-pg*stepW}px)`;
 const b=cur,c=b.ch[ci];const ct=short(c.t);$('pch').textContent=b.ch.length>1?`${ci+1}장, ${ct}`:b.title;$('pn').textContent=`${pg+1} / ${np}쪽`;$('pslider').max=np;$('pslider').value=pg+1;$('pslider').style.setProperty('--v',(np>1?pg/(np-1)*100:100)+'%');
 $('rhead').textContent=b.title;$('rfch').textContent=b.ch.length>1?ct:'';$('rfpg').textContent=`${pg+1} / ${np}`;
 const f=chFrac();store.set('f:'+b.id,f);const cp=store.get('cp:'+b.id,{});if(!(cp[ci]>=f)){cp[ci]=f;store.set('cp:'+b.id,cp)}
 if(ci===b.ch.length-1&&pg>=np-1)markDone()};
const head=()=>{const b=cur;return `${b.ch.length>1?`<p class="ch">${ci+1} / ${b.ch.length}장</p>`:''}`+(ci===0&&b.meta?`<h1>${esc(b.title)}</h1><p style="font-size:.8em;opacity:.75">${esc(b.meta.author)}${b.meta.year?`<br>${esc(b.meta.year)}${/^\d{4}$/.test(b.meta.year)?'년':''} · ${esc(b.meta.yearNote||'')}${b.meta.edition?`, 여기 실은 판본은 ${esc(b.meta.edition)}년`:''}`:''}${/AI/.test(b.meta.lang||'')?'<br>AI가 요즘 말로 옮긴 글 (사람 검토 전)':''}</p><hr>`:'')};
const show=pos=>{const b=cur,c=b.ch[ci];$('ttl').textContent=b.title;applyView();const last=ci===b.ch.length-1;
 const tx0=c.txt||'';$('rd').classList.toggle('dense',tx0.length>200&&(tx0.match(/ /g)||[]).length/tx0.replace(/[\u1160-\u11ff\s]/g,'').length<.2); // 띄어쓰기가 거의 없는 옛 인쇄본
 $('page').innerHTML=head()+render(c)+(last?`<div class="endc"><p class="done">다 읽었어요</p><button class="pri" id="tohome">서재로 돌아가기</button><button id="again">처음부터 다시 읽기</button></div>`:'')+'<span id="pend"></span>';
 measure();pg=pos==='end'?np-1:typeof pos==='number'?Math.min(np-1,Math.max(0,Math.round(pos*np)-1)):0;
 store.set('p:'+b.id,ci);store.set('n:'+b.id,b.ch.length);store.set('seen:'+b.id,1);store.set('last',b.id);addRecent(b.id);$('favb').textContent=isFav(b.id)?'★':'☆';$('favb').setAttribute('aria-pressed',isFav(b.id));paint(false)};
const relayout=()=>{if(!cur||!cur.ch||!$('pend'))return;const f=pg/Math.max(1,np);measure();pg=Math.min(np-1,Math.round(f*np));paint(false)};
const next=()=>{if(!cur||!cur.ch)return;if(pg<np-1){pg++;paint(true)}else if(ci<cur.ch.length-1){ci++;show(0)}else tip('마지막 쪽입니다.')};
const prev=()=>{if(!cur||!cur.ch)return;if(pg>0){pg--;paint(true)}else if(ci>0){ci--;show('end')}else tip('첫 쪽입니다.')};
const turn=d=>{const was=tts.on;if(was)ttsStop(true);d>0?next():prev();if(was)ttsStart()};
const fetchText=async b=>{const r=await fetch('texts/'+encodeURIComponent(b.meta.file));if(!r.ok)throw new Error(r.status);return splitTxt(await r.text())};
const openBook=async(id,c,fromPop)=>{const b=books.find(x=>x.id===id);if(!b)return;$('rd').classList.add('on','hb');document.body.style.overflow='hidden';cur=b;
 if(!fromPop)history.pushState({r:id,t:history.state&&history.state.t},'');
 if(!b.ch){$('ttl').textContent=b.title;$('rd').classList.remove('hb');$('page').style.transform='';$('page').innerHTML='<p>불러오는 중…</p>';try{b.ch=await fetchText(b)}catch(e){$('page').innerHTML='<p>원문을 불러오지 못했습니다. 인터넷에 연결된 뒤 다시 시도해 주세요. 읽던 위치는 그대로 남아 있습니다.</p><div class="endc" style="padding-top:2em"><button class="pri" id="retry">다시 시도</button></div>';return}}
 if(cur!==b)return;$('rd').classList.add('hb');const fresh=c==null;ci=fresh?store.get('p:'+id,0):c;if(ci>=b.ch.length)ci=0;show(fresh?store.get('f:'+id,0):0);
 if(document.fonts&&document.fonts.status!=='loaded')document.fonts.ready.then(relayout);
 if(!tipShown){tipShown=1;store.set('tip2',1);tip('화면 양옆을 누르거나 옆으로 밀면 쪽이 넘어갑니다. 가운데를 누르면 메뉴가 나옵니다.')}};
const closeReaderUI=()=>{ttsStop();cur=null;closeSheetUI();$('rd').classList.remove('on');document.body.style.overflow='';draw()};
const closeReader=()=>{if(history.state&&history.state.r)history.back();else closeReaderUI()};
const tip=m=>{document.querySelectorAll('.tip').forEach(x=>x.remove());const d=document.createElement('div');d.className='tip';d.textContent=m;document.body.appendChild(d);setTimeout(()=>d.remove(),4200)};
addEventListener('resize',()=>{clearTimeout(window._rz);window._rz=setTimeout(relayout,150)});
if(document.fonts)document.fonts.addEventListener('loadingdone',()=>relayout());
// 누르기: 왼쪽 30% 이전 쪽, 오른쪽 30% 다음 쪽, 가운데 메뉴
let swiped=0;
$('rbody').addEventListener('click',e=>{if(!cur)return;const t=e.target;if(Date.now()-swiped<400)return;
 const a=t.closest('a[data-local]');if(a){e.preventDefault();const key=(a.dataset.local.split('/').pop()||'').replace(/\.md$/,'').replace(/^\d+_?/,'').replace(/_/g,'');const hit=books.find(b=>b.title.replace(/\s/g,'').includes(key));if(hit&&key)openBook(hit.id,0);else tip('이 서재에 없는 문서입니다.');return}
 if(t.closest('#again')){ttsStop();ci=0;show(0);return}if(t.closest('#tohome')){closeReader();return}if(t.closest('#retry')){openBook(cur.id,null,true);return}
 if(t.closest('a,button,input'))return;if(getSelection().toString())return;
 const x=e.clientX/innerWidth;if(!$('rd').classList.contains('hb')){$('rd').classList.add('hb');return}
 if(x<.3)turn(-1);else if(x>.7)turn(1);else $('rd').classList.remove('hb')});
let tx=null,ty=null,drag=0;
$('rbody').addEventListener('touchstart',e=>{if(e.touches.length>1){tx=null;return}tx=e.touches[0].clientX;ty=e.touches[0].clientY;drag=0},{passive:true});
$('rbody').addEventListener('touchmove',e=>{if(tx==null||!cur||!cur.ch)return;const dx=e.touches[0].clientX-tx,dy=e.touches[0].clientY-ty;if(!drag&&Math.abs(dx)>12&&Math.abs(dx)>Math.abs(dy))drag=1;if(drag){const pe=$('page');pe.classList.remove('anim');pe.style.transform=`translateX(${-pg*stepW+dx}px)`}},{passive:true});
$('rbody').addEventListener('touchend',e=>{if(tx==null||!cur||!cur.ch)return;const dx=e.changedTouches[0].clientX-tx;tx=null;if(!drag)return;swiped=Date.now();drag=0;
 if(dx<-50&&(pg<np-1||ci<cur.ch.length-1))turn(1);else if(dx>50&&(pg>0||ci>0))turn(-1);else paint(true)});
document.addEventListener('keydown',e=>{if(!cur||!cur.ch||document.querySelector('.sheet.on'))return;if(e.key==='ArrowRight'||e.key==='PageDown'||e.key===' '){e.preventDefault();turn(1)}if(e.key==='ArrowLeft'||e.key==='PageUp'){e.preventDefault();turn(-1)}});
$('pslider').addEventListener('input',()=>{if(!cur)return;pg=+$('pslider').value-1;paint(false)});
$('pslider').addEventListener('change',()=>{if(tts.on){ttsStop(true);ttsStart()}});
$('back').onclick=closeReader;
$('favb').onclick=()=>{if(!cur)return;const v=!isFav(cur.id);store.set('fav:'+cur.id,v?1:0);$('favb').textContent=v?'★':'☆';$('favb').setAttribute('aria-pressed',v);tip(v?'서재의 즐겨찾기에 넣었습니다.':'즐겨찾기에서 뺐습니다.')};
// 목차: 장마다 시작 쪽(책 전체 기준)과 읽은 정도
let tocCache={};
const countPages=()=>{const key=JSON.stringify([cur.id,S,innerWidth,innerHeight]);if(tocCache.key===key&&!tocCache.big)return tocCache.v;const pe=$('page'),keep=pe.innerHTML,kt=pe.style.transform,kp=pg,knp=np;const v=[];
 const len=c=>(c.txt??c.md).length,big=cur.ch.reduce((a,c)=>a+len(c),0)>60000;const rate=big?(()=>{const L=len(cur.ch[ci]);return L>1500?Math.max(40,L/np):Math.max(60,(innerWidth*innerHeight)/(560*S.z*S.z*S.lh/1.85))})():0;
 const save=ci;if(big)for(let i=0;i<cur.ch.length;i++)v.push(i===ci?np:Math.max(1,Math.ceil(len(cur.ch[i])/rate)));else for(let i=0;i<cur.ch.length;i++){ci=i;pe.innerHTML=head()+render(cur.ch[i])+(i===cur.ch.length-1?'<div class="endc"></div>':'')+'<span id="pend"></span>';measure();v.push(np)}ci=save;pe.innerHTML=keep;measure();pg=kp;np=knp;pe.style.transform=kt;tocCache={key,v,big};return v};
$('tocb').onclick=()=>{const pc=countPages(),cp=store.get('cp:'+cur.id,{});let start=1;const total=pc.reduce((a,b)=>a+b,0);const curAbs=pc.slice(0,ci).reduce((a,b)=>a+b,0)+pg+1;
 $('toct').textContent=cur.title;$('tocs').textContent=`지금 ${curAbs}쪽 / 전체 ${tocCache.big?'약 ':''}${total}쪽, 지금 글씨 크기 기준`;
 $('tocl').innerHTML=cur.ch.map((c,i)=>{const s=start;start+=pc[i];const f=i===ci?Math.max(cp[i]||0,chFrac()):(cp[i]||0);const pct=Math.round(f*100);const stt=i===ci?'읽는 중':pct>=100?'다 읽음':pct>0?pct+'% 읽음':'';
  return `<button class="it${i===ci?' cur':''}" data-i="${i}"><b>${/^\s*\d/.test(c.t)?'':(i+1)+'. '}${esc(c.t)}</b><em>${s}쪽</em>${stt?`<span class="st2">${stt}${i===ci?` · ${pg+1}/${pc[i]}쪽`:''}</span>`:''}<span class="bar2"><i style="width:${pct}%"></i></span></button>`}).join('');
 // 출처와 저작권 안내는 목차 맨 아래에 둔다
 const mt=cur.meta;$('tocsrc').innerHTML=mt&&(mt.note||mt.source)?`<b>출처</b>${mt.note?`<span>${esc(mt.note)}</span>`:''}${mt.source?`<a href="${esc(mt.source)}" target="_blank" rel="noopener">원문 보러 가기 ↗</a>`:''}`:'';
 openSheet('toc');requestAnimationFrame(()=>{const c=$('tocl').querySelector('.cur');if(c)c.scrollIntoView({block:'center'})})};
$('aab').onclick=()=>{applyView();openSheet('aa')};
document.querySelectorAll('.sheet').forEach(sh=>sh.addEventListener('click',e=>{const it=e.target.closest('.it');if(it){const i=+it.dataset.i;history.back();setTimeout(()=>{const was=tts.on;ttsStop(true);ci=i;show(0);$('rd').classList.add('hb');if(was)ttsStart()},0);return}if(e.target===sh||e.target.closest('[data-close]'))history.back()}));
$('aa').addEventListener('click',e=>{const b=e.target.closest('[data-k]');if(!b)return;const k=b.dataset.k,v=b.dataset.v;S[k]=/^[\d.]+$/.test(v)?+v:v;applyView();if(k==='rate'){if(tts.on){ttsStop(true);ttsStart()}}else relayout()});
const setZ=z=>{S.z=Math.min(1.8,Math.max(.8,+(+z).toFixed(2)));applyView();relayout()};
$('zp').onclick=()=>setZ(S.z+.1);$('zm').onclick=()=>setZ(S.z-.1);$('zr').addEventListener('input',()=>setZ($('zr').value));
// 읽어주기: 휴대폰에 들어 있는 한국어 음성으로 읽는다 (인터넷·비용 없음)
const tts={on:false,paused:false,els:[],i:0,gen:0};
const sy=window.speechSynthesis;let koVoice=null;const pickVoice=()=>{if(!sy)return;const vs=sy.getVoices();koVoice=vs.find(v=>/^ko/i.test(v.lang)&&v.localService)||vs.find(v=>/^ko/i.test(v.lang))||null};if(sy){pickVoice();sy.onvoiceschanged=pickVoice}
const blocks=()=>[...$('page').querySelectorAll('h1,h2,h3,h4,p,li,blockquote,td,th')].filter(el=>!el.closest('.endc')&&!el.classList.contains('ch')&&el.textContent.trim()&&!el.querySelector('p,li,blockquote'));
const pageOf=el=>{const pe=$('page');return Math.max(0,Math.floor((el.getBoundingClientRect().left-pe.getBoundingClientRect().left+1)/stepW))};
const chunks=t=>{t=t.replace(/\s+/g,' ').trim();const out=[];while(t.length>160){let k=-1;for(const m of t.slice(0,160).matchAll(/[.?!。」』”,]\s/g))k=m.index+1;if(k<40)k=t.lastIndexOf(' ',160);if(k<40)k=160;out.push(t.slice(0,k));t=t.slice(k).trim()}if(t)out.push(t);return out};
const ttsUI=()=>{$('ttsbar').classList.toggle('on',tts.on);$('ttsb').classList.toggle('on',tts.on);$('ttsp').textContent=tts.paused?'이어 듣기':'일시정지'};
const mark=el=>{$('page').querySelectorAll('.tts').forEach(x=>x.classList.remove('tts'));if(el)el.classList.add('tts')};
const speakAt=()=>{const g=++tts.gen;if(tts.i>=tts.els.length){if(ci<cur.ch.length-1){ci++;show(0);tts.els=blocks();tts.i=0;return speakAt()}ttsStop();markDone();tip('끝까지 읽었습니다.');return}
 const el=tts.els[tts.i];mark(el);const p=pageOf(el);if(p!==pg){pg=Math.min(np-1,p);paint(true)}
 const parts=chunks(el.textContent);parts.forEach((t,j)=>{const u=new SpeechSynthesisUtterance(t);u.lang='ko-KR';if(koVoice)u.voice=koVoice;u.rate=+S.rate||1;
  if(j===parts.length-1)u.onend=()=>{if(g!==tts.gen||!tts.on||tts.paused)return;tts.i++;speakAt()};u.onerror=ev=>{if(g!==tts.gen)return;if(ev.error!=='interrupted'&&ev.error!=='canceled'){ttsStop();tip('읽어주기를 할 수 없습니다. 휴대폰 설정에서 한국어 음성(TTS)을 확인해 주세요.')}};sy.speak(u)})};
const ttsStart=()=>{if(!sy){tip('이 브라우저는 읽어주기를 지원하지 않습니다.');return}if(!cur||!cur.ch)return;tts.els=blocks();const i=tts.els.findIndex(el=>pageOf(el)>=pg);tts.i=i<0?tts.els.length:i;
 if(i>0&&pageOf(tts.els[i])>pg)tts.i=i-1;tts.on=true;tts.paused=false;sy.cancel();ttsUI();speakAt()};
function ttsStop(keep){tts.gen++;if(sy)sy.cancel();if(!keep){tts.on=false;tts.paused=false;mark(null)}ttsUI()}
$('ttsb').onclick=()=>{if(tts.on)ttsStop();else{ttsStart();$('rd').classList.add('hb');if(!koVoice&&sy)tip('한국어 음성이 보이지 않으면 휴대폰 설정 → 텍스트 음성 변환에서 한국어를 받아 주세요.')}};
$('ttsp').onclick=()=>{if(!tts.on)return;if(tts.paused){tts.paused=false;ttsUI();speakAt()}else{tts.paused=true;tts.gen++;sy.cancel();ttsUI()}};
$('ttsx').onclick=()=>ttsStop();
$('ttsr').onclick=()=>{const r=[0.8,1,1.2,1.5,2];S.rate=r[(r.indexOf(+S.rate)+1)%r.length];applyView();if(tts.on&&!tts.paused){tts.gen++;sy.cancel();speakAt()}};
document.addEventListener('visibilitychange',()=>{if(document.hidden&&tts.on&&!tts.paused){tts.paused=true;tts.gen++;sy&&sy.cancel();ttsUI()}});

// ── 홈 화면의 버튼들
document.addEventListener('click',e=>{if(e.target.closest('#rd,.sheet,dialog'))return;const t=e.target.closest('[data-id]');if(t){openBook(t.dataset.id,t.dataset.c!=null?+t.dataset.c:null);return}const g=e.target.closest('[data-go]');if(g){go(g.dataset.go);return}const tb=e.target.closest('.tabs button');if(tb)go(tb.dataset.v)});
$('vback').onclick=()=>go(view==='refs'?'mv':'home');
$('setb').onclick=()=>go('set');
$('bq').addEventListener('input',drawBooks);
$('q').addEventListener('input',()=>{const q=$('q').value.trim();if(q.length<2){$('hits').innerHTML='';return}const ql=q.toLowerCase(),out=[];books.forEach(b=>(b.ch||[]).forEach((c,i)=>{const txt=(c.md??c.txt).replace(/[#*|`>\-]/g,' ').replace(/\s+/g,' ');const k=txt.toLowerCase().indexOf(ql);if(k>=0)out.push({b,i,c,s:txt.slice(Math.max(0,k-40),k+q.length+60)})}));(cat.rows||[]).forEach(r=>{if((r.title+r.author).toLowerCase().includes(ql))out.push({row:r})});const tm=books.filter(b=>(b.title+' '+(b.by||'')+' '+(b.cat||'')+' '+yearOf(b)).toLowerCase().includes(ql));const re=new RegExp(esc(q).replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'gi');const mk=s=>esc(s).replace(re,m=>`<mark>${m}</mark>`);const unopened=books.filter(b=>b.meta&&!b.ch).length;$('hits').innerHTML=(tm.length?`<h2>책 <small>${tm.length}권</small></h2><div class="grid">${tm.slice(0,30).map(cover).join('')}</div>`:'')+(out.length&&tm.length?'<h2>본문</h2>':'')+(out.length?`<p class="sub" style="margin:0 0 6px">찾은 곳 ${out.length}개</p>`+out.slice(0,80).map(o=>o.row?`<div class="hit"><b>참고 도서 · ${mk(o.row.title)}</b><span>${esc(o.row.author)}</span></div>`:`<button class="hit" data-id="${esc(o.b.id)}" data-c="${o.i}"><b>${esc(o.b.title)} · ${esc(short(o.c.t))}</b><span>…${mk(o.s)}…</span></button>`).join(''):(tm.length?'':'<p class="quiet">찾은 곳이 없습니다.</p>'))+(unopened?`<p class="note">본문은 한 번 펼친 책에서만 찾습니다. 제목과 지은이는 모든 책에서 찾습니다.</p>`:'')});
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
{const s=$('stars');let h='',r=7;const n=()=>(r=(r*9301+49297)%233280)/233280;for(let i=0;i<60;i++){const x=Math.round(n()*390),y=Math.round(n()*340);if((y>84&&y<272&&x<368)||y<20)continue;h+=`<circle cx="${x}" cy="${y}" r="${(.6+n()*1.1).toFixed(1)}" fill="#f4efe4"/>`}s.innerHTML=h}
(async()=>{try{const r=await fetch('data/catalog.json',{cache:'no-cache'});if(r.ok)cat=await r.json()}catch(e){}
 const sv=await idb.get('scraps');if(sv&&Array.isArray(sv.books))scraps={books:sv.books.filter(b=>b&&typeof b.title==='string'&&Array.isArray(b.pages)).map(b=>({...b,quotes:Array.isArray(b.quotes)?b.quotes:[]}))};
 const saved=checkPriv(await idb.get('priv'));if(saved)priv=saved;else if(await idb.get('priv'))await idb.del('priv');
 build();draw();history.replaceState({},'');
})();
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
try{navigator.storage&&navigator.storage.persist&&navigator.storage.persist()}catch(e){}
}
// 화면 확대·축소 막기 (아이폰은 viewport 설정을 무시할 때가 있어 손짓도 직접 막는다). 글자 크기는 보기 설정에서 바꾼다
['gesturestart','gesturechange','gestureend'].forEach(t=>document.addEventListener(t,e=>e.preventDefault(),{passive:false}));
document.addEventListener('touchmove',e=>{if(e.touches.length>1&&e.cancelable)e.preventDefault()},{passive:false});
document.addEventListener('wheel',e=>{if(e.ctrlKey)e.preventDefault()},{passive:false});
