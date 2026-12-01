// Liệt kê thời gian chụp + căn khớp trong nhóm, chạy process (HDR / ghép lai). node grp.js <IN> <ảnh chính> <ảnh phụ...>
const fs=require('fs'),path=require('path'),vm=require('vm');const [IN,...names]=process.argv.slice(2);
const IRD=require('../core1.js');global.IRD=IRD;['core2.js','core3.js','core4.js','core5.js','seed_18024A.js'].forEach(f=>require('../'+f));
let last=null;global.self={postMessage(m){if(m.type==='done'||m.type==='error')last=m;}};vm.runInThisContext(fs.readFileSync(require('path').join(__dirname,'..','worker.js'),'utf8'));
const send=d=>{self.onmessage({data:d});if(last&&last.type==='error')throw new Error(last.msg+last.stack);return last;};
const calDir=path.join(IN,'Detectors 18024A');const dx=IRD.parseDetectorXml(fs.readFileSync(path.join(calDir,'18024A.xml'),'utf8'));const b=dx.bundles.find(q=>q.name===dx.current);
send({cmd:'calib',dark:fs.readFileSync(path.join(calDir,b.pixmaps.find(p=>p.i===1).file)),light:fs.readFileSync(path.join(calDir,b.pixmaps.find(p=>p.i===2).file)),roi:dx.roi,bundle:b.name,serial:'18024A'});
send({cmd:'setLearn',serial:'18024A',learn:IRD.SEED_LEARN['18024A']});
names.forEach((n,i)=>{const buf=fs.readFileSync(path.join(IN,n));send({cmd:'load',id:i+1,buf:buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.length),name:n});send({cmd:'detect',id:i+1,opt:{k:6,dilate:2,calMode:'on'}});console.log(n,'exp',ST.imgs[i+1].T.info.exposure);});
const t=Date.now();const r=send({cmd:'process',id:1,groupIds:names.map((_,i)=>i+1),alg:'auto',fmode:'replace',prefer:process.env.PREFER||'auto',evaluate:true});
console.log('process',((Date.now()-t)/1000).toFixed(1)+'s kind',r.kind,'mode',r.mode);
r.logs.filter(x=>/Quét|mịn|HDR|Ghép lai/.test(x)).forEach(x=>console.log('  ',x.slice(0,220)));
console.log('helpers',JSON.stringify(r.helpers.map(h=>[h.name,h.used,h.why,h.hdr])));console.log('alt',JSON.stringify(r.alt));
const m=r.metrics;console.log('=>',m.status.text,'diem',m.score&&m.score.toFixed(2),'lech max',m.resMax&&m.resMax.toFixed(1),'giu',[m.keepSpot,m.keepCrack].map(v=>v&&(v*100).toFixed(0)).join('/'),m.linesFused!=null?'line ghep '+m.linesFused+'/'+(m.linesFused+m.linesSingle):'',m.hdr?JSON.stringify(m.hdr):'');
if(process.env.SAVE){const u=new Uint16Array(r.u16);const th=[];const W=2876,H=2350,ds=8;for(let y=0;y<H;y+=ds)for(let x=0;x<W;x+=ds)th.push(u[y*W+x]);fs.writeFileSync(process.env.SAVE,Buffer.from(Uint16Array.from(th).buffer));}
