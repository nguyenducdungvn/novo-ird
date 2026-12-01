const dir=process.argv[2]; process.argv.splice(2,1);
const {IRD,G}=require(dir+'/thu_nghiem/t14.js');
const path=[]; for(let y=60;y<=860;y+=10) path.push([1212+3*Math.sin(y/50),y]);
const r=IRD.measurePath(G,path,{step:24}); const g=r.pts.filter(q=>q.ok);
console.log(dir.split('/').pop(),'ok',g.length,'/',r.pts.length,'tMed',r.tMed&&r.tMed.toFixed(1),'min',r.tMin&&r.tMin.toFixed(1),'max',r.tMax&&r.tMax.toFixed(1),'thin',r.thin.length,'phía ngoài',[...new Set(g.map(q=>Math.sign(q.nox)))].join(','),'cháy',g.filter(q=>q.burn).length);
