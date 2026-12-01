const fs=require('fs');const IRD=require('../v11/core1.js');global.IRD=IRD;require('../v11/core2.js');require('../v11/core3.js');require('../src/core4.js');
const nm=process.argv[2]||'pipeA', useCal=process.argv[3]==='cal';
const g=JSON.parse(fs.readFileSync(nm+'.json'));const W=g.W,H=g.H;
const px=new Uint16Array(fs.readFileSync(nm+'_neg.u16').buffer.slice(0)); const truth=new Float32Array(fs.readFileSync(nm+'_negtruth.f32').buffer.slice(0));
const T={W,H,px,info:{}}; const f=IRD.workView(T);
const ctx={f,W,H,kConfirm:4}; const det=IRD.detectLines(T,{f,k:6});
const calL=g.lines.map(l=>({dir:l.dir,a:l.a,b:l.b,gainDev:l.kind==='dead'?-1:l.g-1,det:1}));
let lines=IRD.mergeLines(det.lines,useCal?calL:[],det.prof,'confirm',2,ctx); IRD.classifyLines(T,lines,f);
const lines11=lines.map(l=>Object.assign({},l));
const pipe=IRD.pipeFind(f,W,H,lines);
console.log('pipe',pipe.ok,pipe.dir,pipe.angleDeg.toFixed(3),'fluid',pipe.fluid&&pipe.fluid.y,pipe.walls.map(w=>w.side+' o'+w.outer.toFixed(1)+' i'+w.inner.toFixed(1)+' t'+w.t.toFixed(1)+' M'+(w.model?w.model.rms.toFixed(4)+'/t'+w.model.t.toFixed(1):'-')).join(' | '));
const gd=IRD.guardLines(f,W,H,lines,{pipe});
lines.forEach(l=>console.log(' ',l.dir+l.a0+'-'+l.b0,l.src,l.kind,l.guard,l.guardWhy));
const sig=IRD.pixNoise(f,W,H,IRD.linesToMask(lines,W,H)); IRD._cur={n:W*H,pipe,sigPix:sig};
const r11=IRD.runAlgo('auto11',f,W,H,lines11).g, r12=IRD.runAlgo('auto',f,W,H,lines).g;
// so với ảnh thật trong vùng thành ống (các hàng thành), mọi cột
function wallErr(out){ const pr=(A)=>{const p=new Float64Array(H);for(let y=0;y<H;y++){const b=[];for(let x=0;x<W;x+=3)b.push(Math.log(A[y*W+x]));b.sort((a,c)=>a-c);p[y]=b[b.length>>1];}return p;}; const pO=pr(out),pT=pr(truth); let mx=0,se=0,n=0; for(const w of Object.values(g.walls)){ const lo=Math.round(Math.min(w.outer,w.inner))-3,hi=Math.round(Math.max(w.outer,w.inner))+3; for(let y=lo;y<=hi;y++){const e=pO[y]-pT[y]; mx=Math.max(mx,Math.abs(e)); se+=e*e;n++;}} return {profRmsPct:+(100*Math.sqrt(se/n)).toFixed(2), profMaxPct:+(100*mx).toFixed(2)}; }
const tw=(A)=>IRD.wallThickness(A,W,H,pipe,{}).map(w=>w.side+' t~'+(w.tMed&&w.tMed.toFixed(1))+' thin:'+w.thin.map(q=>q.x0+'-'+q.x1+'('+q.tMin.toFixed(1)+')').join(','));
console.log('goc   ',JSON.stringify(wallErr(f)),tw(f));
console.log('v1.1  ',JSON.stringify(wallErr(r11)),tw(r11));
console.log('v1.2  ',JSON.stringify(wallErr(r12)),tw(r12));
console.log('that  ',tw(truth));
for(const id of ['auto11','auto']){ const t=IRD.wallSelfTest(id,f,W,H,lines,pipe,{sigPix:sig}); console.log('wallTest',id,t&&JSON.stringify({n:t.n,keepWall:t.keepWall&&t.keepWall.toFixed(2),mean:t.keepWallMean&&t.keepWallMean.toFixed(2),dThick:t.dThickMax&&t.dThickMax.toFixed(2)}));
  if(t) t.tests.forEach(q=>console.log('   ',q.side,q.pos,q.kind,q.skip||('giữ '+(q.keepDepth*100).toFixed(0)+'% dT '+(q.dThick==null?'-':q.dThick.toFixed(2))+' err '+q.err.toFixed(2)))); }
fs.writeFileSync(nm+'_r11.f32',Buffer.from(r11.buffer));fs.writeFileSync(nm+'_r12.f32',Buffer.from(r12.buffer));
const sh=IRD.suggestShot2(lines,pipe,W,H,{pitch:0.14}); console.log(sh.text.join('\n'));
{ const pr=(A)=>{const p=new Float64Array(H);for(let y=0;y<H;y++){const b=[];for(let x=0;x<W;x+=3)b.push(Math.log(A[y*W+x]));b.sort((a,c)=>a-c);p[y]=b[b.length>>1];}return p;};
  const pT=pr(truth),p1=pr(r11),p2=pr(r12),p0=pr(f);
  for(const l of g.lines.filter(l=>l.dir==='h')){ const s=[]; for(let y=l.a-3;y<=l.b+3;y++) s.push(y+':'+[p0,p1,p2].map(p=>((p[y]-pT[y])*100).toFixed(1)).join('/')); console.log(l.note,l.kind,s.join(' ')); } }
