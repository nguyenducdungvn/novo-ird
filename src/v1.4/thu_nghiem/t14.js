// Thử lõi đo v1.4 bằng Node: node t14.js <ảnh.tif> [lệnh...]
const fs=require('fs'), path=require('path'), vm=require('vm');
const dir=path.join(__dirname,'..'); const src=['core1.js','core2.js','core3.js','core4.js','core5.js','core6.js','seed_18024A.js'].map(n=>fs.readFileSync(path.join(dir,n),'utf8')).join('\n');
const ctx={process,console,Math,Date,Float32Array,Float64Array,Uint8Array,Uint16Array,Int32Array,Uint32Array,Int16Array,ArrayBuffer,DataView,TextDecoder,TextEncoder,JSON,Array,Object,Number,String,isFinite,parseInt,parseFloat,Infinity,NaN,Error,Map,Set,Promise};
vm.createContext(ctx); vm.runInContext(src+';this.IRD=IRD;',ctx); const IRD=ctx.IRD;
const f=process.argv[2]; const buf=fs.readFileSync(f); const T=IRD.readTiff(buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.length));
const G=IRD.darkMap(T.px,T.W,T.H,T.info&&T.info.negative); module.exports={IRD,T,G};
if(require.main===module){
  const cmd=process.argv[3]||'pipes';
  if(cmd==='pipes'){ (async()=>{let t=Date.now(); const r=await IRD.findPipes(G,{}); console.log('ms',Date.now()-t,'seeds',r.seeds,'tries',r.tries);
    r.tracks.forEach(k=>{const g=k.pts.filter(p=>p.ok); console.log('thanh',k.id,k.inside?'TRONG ONG '+k.inside:'','n',g.length,'len',k.len.toFixed(0),'tMed',k.tMed&&k.tMed.toFixed(1),'min',k.tMin&&k.tMin.toFixed(1),'max',k.tMax&&k.tMax.toFixed(1),'turn',k.turn.toFixed(0),'thin',JSON.stringify(k.thin.map(z=>[z.i0,z.i1,z.tMin.toFixed(1)])),'from',g[0].ex.toFixed(0)+','+g[0].ey.toFixed(0),'to',g[g.length-1].ex.toFixed(0)+','+g[g.length-1].ey.toFixed(0));});
    r.pipes.forEach(p=>console.log('ONG',p.id,'walls',p.walls,'OD',p.od.toFixed(1),'len',p.len.toFixed(0),'turn',p.turn.toFixed(1),'Rb',p.rBend&&p.rBend.toFixed(0),'t',p.tMed.map(v=>v&&v.toFixed(1))));
  r.tracks.forEach(k=>console.log('blur',k.id,JSON.stringify(k.blur)));})();
  }
  if(cmd==='click'){ for(const s of process.argv.slice(4)){ const [x,y]=s.split(',').map(Number); const m=IRD.measureClick(G,x,y); console.log(s, m.ok? `t=${m.t.toFixed(2)} edge=${m.ex.toFixed(1)},${m.ey.toFixed(1)} peak=${m.px.toFixed(1)},${m.py.toFixed(1)} nout=${m.nox.toFixed(2)},${m.noy.toFixed(2)} prom=${m.prom.toFixed(3)} rise=${m.rise.toFixed(3)}`:m.why);} }
  if(cmd==='anom'){ const f=IRD.workView(T); const pipe=IRD.pipeFind(f,T.W,T.H,[]); console.log('pipe',pipe&&pipe.ok,pipe&&pipe.dir,pipe&&pipe.walls.map(w=>w.outer.toFixed(0)+'/'+w.inner.toFixed(0)));
    const skipCols=new Uint8Array(T.W), skipRows=new Uint8Array(T.H); (process.argv[4]||'').split(';').filter(Boolean).forEach(z=>{const [d,a,b]=z.split(','); for(let i=+a-2;i<=+b+2;i++) (d==='v'?skipCols:skipRows)[i]=1;});
    (async()=>{ const P=process.argv.includes('straight')?null:await IRD.findPipes(G,{}); let t=Date.now(); const A=IRD.anomalyMap(G,P&&P.pipes.length?{pipes:P.pipes}:{pipe},{skipCols,skipRows}); console.log('mode',A.mode,'ms',Date.now()-t,'noise',A.info.noise.toFixed(4),'n',A.blobs.length);
    A.blobs.slice(0,12).forEach(b=>console.log(b.id,b.sign>0?'+':'-',b.x.toFixed(0),b.y.toFixed(0),'bbox',b.x0,b.x1,b.y0,b.y1,'area',b.area,'z',b.zPeak.toFixed(1),'dD%',(b.dDmean*100).toFixed(2)));
    })(); }
}
