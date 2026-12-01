const {IRD,G}=require('./t14.js');
for(const s of process.argv.slice(3)){ const [x,y]=s.split(',').map(Number); const m=IRD.measureClick(G,x,y); if(!m.ok){console.log(s,m.why);continue;}
  const t0=Date.now(); const q=IRD.measureAt(G,m.cx,m.cy,m.nox,m.noy,{L:Math.round(m.t+80),need:'track',sExpPk:-m.t/2,tExp:m.t,fit:true}); 
  console.log(s,'raw',m.t.toFixed(2),'fit',q.fit&&q.fit.t.toFixed(2),'ok',q.fit&&q.fit.ok,'sig',q.fit&&q.fit.sigma.toFixed(2),'tail',q.fit&&q.fit.tail.toFixed(2),'lam',q.fit&&q.fit.lam.toFixed(1),'rms',q.fit&&q.fit.rms.toFixed(4),'noise',q.fit&&q.fit.noise.toFixed(4),'ms',Date.now()-t0); }
