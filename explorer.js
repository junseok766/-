// 원자료 탐색 + 380부문 수요충격 시뮬레이터 (data/*.json은 기본부문 엑셀을 변환한 파일)
const cache = {};
const load = async id => cache[id] || (cache[id] = await (await fetch(`data/sheet${id}.json`)).json());
const fmt = v => v==null ? '' : (typeof v==='number' ? (Number.isInteger(v)||Math.abs(v)>=1000 ? Math.round(v).toLocaleString() : String(+v.toPrecision(6))) : v);
const esc = s => String(s).replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));

// ---------- 원자료 탐색 ----------
let X=null, META=null;
async function expInit(){
  if(META) return;
  META = await (await fetch('data/meta.json')).json();
  $('xs').innerHTML = META.map(m=>`<option value="${m.id}">${m.id+1}. ${m.title}${m.unit?' ('+m.unit.replace('단위 : ','')+')':''}</option>`).join('');
  await expSheet();
}
async function expSheet(){
  $('xinfo').textContent='불러오는 중…';
  X = await load(+$('xs').value);
  $('xq').value=''; expRows(); 
}
function expRows(){
  const q=$('xq').value.trim();
  const idx=X.rowNames.map((n,i)=>i).filter(i=>!q||(X.rowNames[i]+X.rowCodes[i]).includes(q)).slice(0,500);
  $('xr').innerHTML=idx.map(i=>`<option value="${i}">${X.rowCodes[i]} ${X.rowNames[i]}</option>`).join('');
  expTable();
}
function expTable(){
  const i=+$('xr').value, q=$('xc').value.trim(), nz=$('xnz').checked;
  if(isNaN(i)||!X.data[i]){$('xtable').innerHTML='';$('xinfo').textContent='일치하는 행이 없습니다.';return}
  const rows=[];
  X.colCodes.forEach((c,j)=>{const v=X.data[i][j];
    if((nz&&(v===0||v==null))||(q&&!(X.colNames[j]+c).includes(q))) return;
    rows.push(`<tr><td>${esc(c)}</td><td>${esc(X.colNames[j])}</td><td class="num">${fmt(v)}</td></tr>`)});
  $('xinfo').textContent=`${X.rowCodes[i]} ${X.rowNames[i]} → ${rows.length}개 열 표시`;
  $('xtable').innerHTML='<tr><th>열 코드</th><th>열 이름</th><th>원자료 값</th></tr>'+rows.join('');
}
$('xs').addEventListener('change',expSheet);
$('xq').addEventListener('input',expRows);
$('xr').addEventListener('change',expTable);
$('xc').addEventListener('input',expTable);
$('xnz').addEventListener('change',expTable);

// ---------- 수요충격 시뮬레이터 ----------
const N=380; let L,M,V,names,codes,scen=[]; 
let loading=false;
async function shockLoad(){
  loading=true; $('sstat').textContent='불러오는 중…';
  [L,M,V]=await Promise.all([load(6),load(7),load(8)]);
  codes=L.colCodes.slice(0,N); names=L.colNames.slice(0,N);
  // 검증: 국산 최종수요 1단위당 부가가치유발 + 수입유발 = 1, 생산유발 열합 = 표의 열합 행
  let maxId=0,maxSum=0,zero=0;
  for(let j=0;j<N;j++){let m=0,v=0,l=0;for(let i=0;i<N;i++){m+=M.data[i][j]||0;v+=V.data[i][j]||0;l+=L.data[i][j]||0}
    if(m+v===0){zero++}else maxId=Math.max(maxId,Math.abs(m+v-1));
    maxSum=Math.max(maxSum,Math.abs(l-(L.data[N][j]||0)))}
  $('verify').textContent=`부문 수: ${N}개 (코드 ${codes[0]}~${codes[N-1]})\n부가가치유발 + 수입유발 = 1 검증: 최대 오차 ${maxId.toExponential(2)} (계수가 모두 0인 열 ${zero}개 제외)\n생산유발계수 열합 vs 표의 열합 행: 최대 오차 ${maxSum.toExponential(2)}\n결과: ${maxId<1e-4&&maxSum<1e-3?'통과':'확인 필요'}`;
  $('sstat').textContent='불러오기 완료'; $('sload').disabled=true; loading=false; shockSel();
}
function shockSel(){
  const q=$('sq').value.trim();
  $('ss').innerHTML=names.map((n,i)=>[i,n]).filter(([i,n])=>!q||(n+codes[i]).includes(q)).slice(0,300).map(([i,n])=>`<option value="${i}">${codes[i]} ${n}</option>`).join('');
}
function shockList(){
  $('slist').innerHTML=scen.length?scen.map((s,k)=>`<li>${codes[s.i]} ${esc(names[s.i])}: +${s.a.toLocaleString()}백만원 <button class="btn ghost" data-k="${k}">삭제</button></li>`).join(''):'<li>시나리오를 추가하세요.</li>';
  shockCalc();
}
let simChart;
function shockCalc(){
  if(!scen.length){$('sres').innerHTML='';return}
  const d=new Float64Array(N); scen.forEach(s=>d[s.i]+=s.a);
  const out=[]; let tp=0,tm=0,tv=0;
  for(let i=0;i<N;i++){let p=0,m=0,v=0;
    for(let j=0;j<N;j++){const x=d[j]; if(!x) continue; p+=L.data[i][j]*x; m+=M.data[i][j]*x; v+=V.data[i][j]*x}
    out.push({i,p,m,v}); tp+=p;tm+=m;tv+=v}
  const dt=d.reduce((a,b)=>a+b,0);
  out.sort((a,b)=>b.p-a.p); window.__out=out;
  const top=out.slice(0,15);
  $('sres').innerHTML=`<div class="cards"><div>수요 증가<b>${Math.round(dt).toLocaleString()}</b>백만원</div><div>생산유발<b>${Math.round(tp).toLocaleString()}</b>승수 ${(tp/dt).toFixed(3)}</div><div>수입유발<b>${Math.round(tm).toLocaleString()}</b>수입유발률 ${(tm/dt*100).toFixed(1)}%</div><div>부가가치유발<b>${Math.round(tv).toLocaleString()}</b>부가가치율 ${(tv/dt*100).toFixed(1)}%</div></div>
  <h2>생산유발액 상위 15개 산업</h2><button id="scsv" class="btn">전체 380개 산업 CSV 다운로드</button>
  <div class="chart tall" style="margin-top:10px"><canvas id="cShock"></canvas></div>
  <div class="scroll" style="margin-top:12px"><table><tr><th>코드</th><th>산업</th><th>생산</th><th>수입</th><th>부가가치</th></tr>${top.map(r=>`<tr><td>${codes[r.i]}</td><td>${esc(names[r.i])}</td><td class="num">${Math.round(r.p).toLocaleString()}</td><td class="num">${Math.round(r.m).toLocaleString()}</td><td class="num">${Math.round(r.v).toLocaleString()}</td></tr>`).join('')}</table></div>
  <div class="guide" id="g-shock"></div><p class="note">단위: 백만원. 수입은 해당 상품의 수입 유발액, 부가가치는 해당 산업에서 생기는 부가가치입니다.</p>`;
  guide('shock','막대는 증가한 수요를 채우기 위해 각 산업에서 늘어나는 생산(파랑), 수입(금색), 부가가치(초록)입니다. 대체로 첫 막대가 충격을 직접 받은 산업이고, 나머지는 연관 산업으로의 파급입니다.',`수요 ${Math.round(dt).toLocaleString()}백만원이 전 산업에서 생산 ${Math.round(tp).toLocaleString()}백만원(승수 ${(tp/dt).toFixed(2)})을 유발합니다. 이 중 ${(tm/dt*100).toFixed(1)}%는 수입으로 빠져나가고 ${(tv/dt*100).toFixed(1)}%가 국내 부가가치로 남습니다. 직접 충격 산업 다음으로 생산유발이 큰 산업은 ${names[top[1].i]}입니다.`);
  draw('cShock',{type:'bar',data:{labels:top.map(r=>names[r.i]),datasets:[{label:'생산유발액(백만원)',data:top.map(r=>Math.round(r.p)),backgroundColor:C().ex},{label:'수입(백만원)',data:top.map(r=>Math.round(r.m)),backgroundColor:C().im},{label:'부가가치(백만원)',data:top.map(r=>Math.round(r.v)),backgroundColor:C().lab}]},options:{indexAxis:'y'}});
  $('scsv').onclick=()=>{const csv='\ufeff코드,산업,생산유발액,수입유발액,부가가치유발액\n'+window.__out.map(r=>`${codes[r.i]},"${names[r.i]}",${r.p.toFixed(0)},${r.m.toFixed(0)},${r.v.toFixed(0)}`).join('\n');
    const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));a.download='shock_result.csv';a.click()};
}
$('sload').addEventListener('click',shockLoad);
$('sq').addEventListener('input',()=>L&&shockSel());
$('sadd').addEventListener('click',()=>{if(!L){$('sstat').textContent='먼저 기본부문을 불러오세요.';return}
  const a=+$('sa').value; if(!(a>0)||$('ss').value==='') {$('sstat').textContent='산업을 고르고 0보다 큰 금액을 입력하세요.';return}
  scen.push({i:+$('ss').value,a}); shockList()});
$('sclr').addEventListener('click',()=>{scen=[];shockList()});
$('slist').addEventListener('click',e=>{const k=e.target.dataset.k; if(k!=null){scen.splice(+k,1);shockList()}});
const PRESETS=[
 ['집적회로(반도체) 수출 +10조원','3102',10000000],
 ['승용차 수출 +5조원','4011',5000000],
 ['석유화학중간제품 수출 +3조원','1713',3000000],
 ['비교: 일반음식점 소비 +3조원','5811',3000000]];
$('presets').innerHTML=PRESETS.map((p,k)=>`<button class="btn" data-k="${k}">${p[0]}</button>`).join('');
$('presets').addEventListener('click',async e=>{const k=e.target.dataset.k; if(k==null) return;
  if(!L) await shockLoad();
  const [,code,a]=PRESETS[k]; scen=[{i:codes.indexOf(code),a}]; shockList()});
renderers.exp=expInit; renderers.shock=()=>{ if(!L && !loading) shockLoad() };
if(['exp','shock'].includes(current)) renderers[current]();
