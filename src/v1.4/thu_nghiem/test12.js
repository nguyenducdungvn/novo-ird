// So sánh v1.1 / v1.2 trên thư mục ảnh thật. node test12.js <Nguon v1.1> <thư mục ảnh> <ra>
const fs=require('fs'),path=require('path');
const [SRC,IN,OUT]=process.argv.slice(2); fs.mkdirSync(OUT,{recursive:true});
const IRD=require(path.join(SRC,'core1.js'));global.IRD=IRD;require(path.join(SRC,'core2.js'));require(path.join(SRC,'core3.js'));require(path.join(__dirname,'..','core4.js')); require(path.join(__dirname,'..','seed_18024A.js'));
const log=(...a)=>{console.log(...a);fs.appendFileSync(path.join(OUT,'log.txt'),a.join(' ')+'\n');};
function loadCal(dir){const xf=fs.readdirSync(dir).find(n=>/\.xml$/i.test(n)&&/CorrectionBundles/.test(fs.readFileSync(path.join(dir,n),'utf8')));
 const dx=IRD.parseDetectorXml(fs.readFileSync(path.join(dir,xf),'utf8'));const b=dx.bundles.find(q=>q.name===dx.current);
 const fp=n=>[path.join(dir,b.name,n),path.join(dir,n)].find(p=>fs.existsSync(p));const p1=b.pixmaps.find(p=>p.i===1),p2=b.pixmaps.find(p=>p.i===2);
 const cal=IRD.calibDefects(IRD.readTiff(fs.readFileSync(fp(p1.file))),p2?IRD.readTiff(fs.readFileSync(fp(p2.file))):null);cal.roi=dx.roi;return cal;}
const calDir=fs.readdirSync(IN).map(n=>path.join(IN,n)).find(p=>fs.statSync(p).isDirectory()&&/detector|hieu chuan|calib/i.test(p));
const cal=calDir?loadCal(calDir):null;
const files=fs.readdirSync(IN).filter(n=>/\.tiff?$/i.test(n)&&!/_IRD/i.test(n)).sort();
const scene=n=>n.replace(/\.tiff?$/i,'').split(/[ _]/)[0].replace(/-\d$/,'');
function det(T,f){const W=T.W,H=T.H,ctx={f,W,H,kConfirm:4};const d=IRD.detectLines(T,{f,k:6});const conf=IRD.mergeLines(d.lines,[],d.prof,'none',0,ctx);
 let lines; if(cal){const fit=IRD.fitCalib(cal,cal.roi,conf,T);lines=IRD.mergeLines(d.lines,fit.lines,d.prof,'confirm',2,ctx);}else lines=IRD.mergeLines(d.lines,[],d.prof,'none',2,ctx);
 IRD.classifyLines(T,lines,f);return lines;}
// lượt 1: học bản đồ line
const learnF=path.join(OUT,'learn.json'); const learn=fs.existsSync(learnF)?JSON.parse(fs.readFileSync(learnF)):{serial:'',items:[]}; const cache={}; const pre=!fs.existsSync(learnF);
for(const n of files){ if(!pre) continue;const T=IRD.readTiff(fs.readFileSync(path.join(IN,n))),f=IRD.workView(T);const L=det(T,f);cache[n]=L.map(l=>Object.assign({},l));learn.serial=T.info.serial; IRD.learnAdd(learn,L,scene(n));}
fs.writeFileSync(path.join(OUT,'learn.json'),JSON.stringify(learn));
log('Bản đồ học:',learn.items.length,'line,',learn.nScenes,'cảnh; line ở >=3 cảnh:',learn.items.filter(q=>q.n>=3).map(q=>q.dir+q.a+'-'+q.b+'('+q.n+')').join(' '));
const sumF=path.join(OUT,'sum.json'); const sum=fs.existsSync(sumF)?JSON.parse(fs.readFileSync(sumF)):[]; const done=new Set(sum.map(r=>r.file)); let budget=+(process.argv[5]||3);
for(const n of files){ if(done.has(n)||budget<=0) continue; budget--; const t0=Date.now();
 const T=IRD.readTiff(fs.readFileSync(path.join(IN,n))),f=IRD.workView(T),W=T.W,H=T.H;
 if(!cache[n]) cache[n]=det(T,f); const L11=cache[n].map(l=>Object.assign({},l)), L12=cache[n].map(l=>Object.assign({},l));
 const pipe=IRD.pipeFind(f,W,H,L12); IRD.guardLines(f,W,H,L12,{learn,scene:scene(n),pipe});
 const pipe2=IRD.pipeFind(f,W,H,L12); // dò lại khi đã bỏ line cấu trúc
 const sig=IRD.pixNoise(f,W,H,IRD.linesToMask(L12,W,H)); IRD._cur={n:W*H,pipe:pipe2,sigPix:sig};
 const e11=IRD.evaluate('auto11',f,W,H,L11,{sigPix:sig,maxTest:8}), e12=IRD.evaluate('auto',f,W,H,L12,{sigPix:sig,maxTest:8});
 const st11=IRD.resultStatus({keepSpot:e11.keepSpot,keepCrack:e11.keepCrack,resMax:e11.residual.max,noiseRatio:e11.noiseRatio}), st12=IRD.resultStatus({keepSpot:e12.keepSpot,keepCrack:e12.keepCrack,resMax:e12.residual.max,noiseRatio:e12.noiseRatio});
 // mức v1.1 làm thay đổi các dải bị coi là cấu trúc
 const structs=L12.filter(l=>l.guard==='struct'); const chg=[];
 for(const l of structs){ let s=0,c=0,mx=0,bx=0,by=0; const tr=l.dir==='v',M=tr?H:W;
   for(let y=l.a;y<=l.b;y++)for(let x=0;x<M;x+=2){const i=tr?x*W+y:y*W+x;const a=f[i],b=e11.g[i];if(a>300&&a<65000&&b>0){const d=Math.abs(Math.log(b)-Math.log(a));s+=d;c++;if(d>mx){mx=d;bx=tr?y:x;by=tr?x:y;}}}
   chg.push({id:l.id,dir:l.dir,a:l.a,b:l.b,meanPct:c?100*s/c:0,maxPct:100*mx,x:bx,y:by,why:l.guardWhy}); }
 const wt11=pipe2&&pipe2.ok?IRD.wallSelfTest('auto11',f,W,H,L12,pipe2,{sigPix:sig}):null, wt12=pipe2&&pipe2.ok?IRD.wallSelfTest('auto',f,W,H,L12,pipe2,{sigPix:sig}):null;
 const th0=pipe2&&pipe2.ok?IRD.wallThickness(f,W,H,pipe2):null, th11=pipe2&&pipe2.ok?IRD.wallThickness(e11.g,W,H,pipe2):null, th12=pipe2&&pipe2.ok?IRD.wallThickness(e12.g,W,H,pipe2):null;
 const shot=IRD.suggestShot2(L12,pipe2,W,H,{pitch:0.139});
 const r={file:n,ms:Date.now()-t0,nLines:L12.length,nStruct:structs.length,nReal:L12.length-structs.length,
  v11:{score:+e11.score.toFixed(2),keep:[+(e11.keepSpot*100).toFixed(0),+(e11.keepCrack*100).toFixed(0)],res:+e11.residual.max.toFixed(1),nr:+e11.noiseRatio.toFixed(2),st:st11.text},
  v12:{score:+e12.score.toFixed(2),keep:[+(e12.keepSpot*100).toFixed(0),+(e12.keepCrack*100).toFixed(0)],res:+e12.residual.max.toFixed(1),nr:+e12.noiseRatio.toFixed(2),st:st12.text},
  pipe:pipe2&&{ok:pipe2.ok,dir:pipe2.dir,ang:+pipe2.angleDeg.toFixed(2),walls:pipe2.walls.map(w=>({side:w.side,outer:+w.outer.toFixed(1),inner:+w.inner.toFixed(1),t:+w.t.toFixed(1),mrms:w.model&&+w.model.rms.toFixed(4)})),fluid:pipe2.fluid&&pipe2.fluid.y},
  wall:{v11:wt11&&{n:wt11.n,keep:wt11.keepWall,dT:wt11.dThickMax},v12:wt12&&{n:wt12.n,keep:wt12.keepWall,dT:wt12.dThickMax}},
  thick:th0&&th0.map((w,i)=>({side:w.side,goc:w.tMed,v11:th11[i].tMed,v12:th12[i].tMed,thin0:w.thin.length,thin11:th11[i].thin.length,thin12:th12[i].thin.length,nv:w.nValid})),
  struct:chg.sort((p,q)=>q.meanPct-p.meanPct), lines:L12.map(l=>({id:l.id,d:l.dir+l.a0+'-'+l.b0,src:l.src,k:l.kind,g:l.guard,n:l.learnN,why:l.guardWhy})), shot:shot.text};
 sum.push(r); log(JSON.stringify({file:n,ms:r.ms,nStruct:r.nStruct,v11:r.v11,v12:r.v12,pipe:r.pipe&&[r.pipe.dir,r.pipe.walls.length],wall:r.wall,thick:r.thick}));
 // ảnh cắt: 2 dải cấu trúc bị v1.1 đổi nhiều nhất
 const crops=[]; chg.slice(0,0).forEach(c=>{ const cw=360,chh=240; const x0=Math.max(0,Math.min(W-cw,c.x-cw/2)),y0=Math.max(0,Math.min(H-chh,c.y-chh/2));
   const pack=A=>{const o=new Float32Array(cw*chh);for(let y=0;y<chh;y++)for(let x=0;x<cw;x++)o[y*cw+x]=A[(y0+y)*W+x0+x];return Buffer.from(o.buffer);};
   const nm=n.replace(/\.tif+$/i,'')+'_'+c.dir+c.a; fs.writeFileSync(path.join(OUT,nm+'.crop'),Buffer.concat([pack(f),pack(e11.g),pack(e12.g)])); crops.push({nm,x0,y0,cw,chh,line:c}); });
 r.crops=crops;
 fs.writeFileSync(path.join(OUT,'sum.json'),JSON.stringify(sum,null,1));
}
log('XONG');
