// Thử file nhóm (HDR-IRD / MER-IRD) cho một nhóm ảnh. node gp.js <IN> <ra> <ảnh...>
const fs=require('fs'),path=require('path'),vm=require('vm');const [IN,OUT,...names]=process.argv.slice(2);
const IRD=require('../core1.js');global.IRD=IRD;['core2.js','core3.js','core4.js','core5.js','seed_18024A.js'].forEach(f=>require('../'+f));
let last=null;global.self={postMessage(m){if(m.type==='done'||m.type==='error')last=m;}};vm.runInThisContext(fs.readFileSync(path.join(__dirname,'..','worker.js'),'utf8'));
const send=d=>{self.onmessage({data:d});if(last&&last.type==='error')throw new Error(last.msg+last.stack);return last;};
const calDir=path.join(IN,'Detectors 18024A');const dx=IRD.parseDetectorXml(fs.readFileSync(path.join(calDir,'18024A.xml'),'utf8'));const b=dx.bundles.find(q=>q.name===dx.current);
send({cmd:'calib',dark:fs.readFileSync(path.join(calDir,b.pixmaps.find(p=>p.i===1).file)),light:fs.readFileSync(path.join(calDir,b.pixmaps.find(p=>p.i===2).file)),roi:dx.roi,bundle:b.name,serial:'18024A'});
send({cmd:'setLearn',serial:'18024A',learn:IRD.SEED_LEARN['18024A']});
names.forEach((n,i)=>{const buf=fs.readFileSync(path.join(IN,n));send({cmd:'load',id:i+1,buf:buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.length),name:n});send({cmd:'detect',id:i+1,opt:{k:6,dilate:2,calMode:'on'}});});
const t=Date.now();const r=send({cmd:'groupProducts',ids:names.map((_,i)=>i+1),evaluate:!process.env.NOEVAL,alg:'auto'});
console.log('groupProducts',((Date.now()-t)/1000).toFixed(1)+'s', r.products.length,'file');
fs.mkdirSync(OUT,{recursive:true});
r.products.forEach(p=>{ console.log('*',p.kind,p.members.join(' + '),p.W+'x'+p.H, p.kind==='hdr'?JSON.stringify({st:p.metrics.status.text,res:p.metrics.resMax,hdr:p.metrics.hdr&&{burnFilled:+p.metrics.hdr.burnFilled.toFixed(3),b:+p.metrics.hdr.scale.b.toFixed(3)}}):JSON.stringify({info:p.info,regs:p.regs.map(q=>[q.name,q.rot,+q.dx.toFixed(0),+q.dy.toFixed(0)])}));
  p.logs.forEach(x=>console.log('   ',x.slice(0,200)));
  const u=new Uint16Array(p.u16),ds=8,w=Math.floor(p.W/ds),h=Math.floor(p.H/ds),th=new Uint16Array(w*h);for(let y=0;y<h;y++)for(let x=0;x<w;x++)th[y*w+x]=u[y*ds*p.W+x*ds];
  fs.writeFileSync(path.join(OUT,names[0].split(' ')[0]+'_'+p.kind+'_'+w+'x'+h+'.u16'),Buffer.from(th.buffer));
  // ghi TIFF thật để kiểm tra đọc lại
  const I=ST.imgs[p.id]; const bytes=IRD.writeNovoTiff(I.T,u,IRD.derivedXml(I.T.xml,'test '+p.kind)); const T3=IRD.readTiff(bytes); console.log('   TIFF ghi/đọc lại:',T3.W+'x'+T3.H,bytes.length,'byte');
});
