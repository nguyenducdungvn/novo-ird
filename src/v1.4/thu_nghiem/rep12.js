// Dữ liệu báo cáo cho 1 ảnh thật (để dựng PDF mẫu). node rep12.js <Nguon v1.1> <IN> <OUT> <tên ảnh>
const fs=require('fs'),path=require('path'),vm=require('vm'),zlib=require('zlib');const [SRC,IN,OUT,name]=process.argv.slice(2);
const IRD=require(path.join(SRC,'core1.js'));global.IRD=IRD;require(path.join(SRC,'core2.js'));require(path.join(SRC,'core3.js'));require(path.join(__dirname,'..','core4.js')); require(path.join(__dirname,'..','seed_18024A.js'));
global.self={postMessage(){}}; vm.runInThisContext(fs.readFileSync(path.join(__dirname,'..','worker.js'),'utf8'));
const learn=JSON.parse(fs.readFileSync(path.join(OUT,'learn.json')));
const calDir=path.join(IN,'Detectors 18024A');const dx=IRD.parseDetectorXml(fs.readFileSync(path.join(calDir,'18024A.xml'),'utf8'));const b=dx.bundles.find(q=>q.name===dx.current);
const cal=IRD.calibDefects(IRD.readTiff(fs.readFileSync(path.join(calDir,b.pixmaps.find(p=>p.i===1).file))),IRD.readTiff(fs.readFileSync(path.join(calDir,b.pixmaps.find(p=>p.i===2).file))));cal.roi=dx.roi;cal.bundle=b.name;cal.serial='18024A';
ST.cal=cal; ST.learn[learn.serial]=learn;
const T=IRD.readTiff(fs.readFileSync(path.join(IN,name)));const I={T,f:IRD.workView(T),name,lines:[]};ST.imgs[1]=I;
const out=detectImg(I,{k:6,dilate:2,calMode:'on',pitch:0.139});
const sig=IRD.pixNoise(I.f,T.W,T.H,maskOf(I));curSet(I,sig);
const e=IRD.evaluate('auto',I.f,T.W,T.H,I.lines,{sigPix:sig,maxTest:8});const met=addWall(metricsOf(e),wallMetrics('auto',I,I.lines,sig));met.status=IRD.resultStatus(met);
const u=IRD.toU16(e.g,T);const rep=reportData(I,u,{pitch:0.139,maxW:640});
const o={name,info:T.info,W:T.W,H:T.H,lines:stripLines(I.lines),pipe:out.pipe,shot:out.shot,onWall:out.onWall,met,rep:Object.assign({},rep,{A:Buffer.from(rep.A).toString('base64'),B:Buffer.from(rep.B).toString('base64')}),bundle:cal.bundle};
fs.writeFileSync(path.join(OUT,'rep_'+name.replace(/\W+/g,'_')+'.json.gz'),zlib.gzipSync(JSON.stringify(o)));console.log('ok',met.status.text,JSON.stringify(out.pipe).slice(0,300));
