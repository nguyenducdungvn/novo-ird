const {IRD,G}=require('./t14.js'); const [x,y]=process.argv[3].split(',').map(Number);
const m=IRD.measureClick(G,x,y,{fit:false}); const P=IRD.profileAt(G,m.cx,m.cy,m.nox,m.noy,90,8);
console.log('t',m.t.toFixed(1),'sE',m.sE.toFixed(1),'sP',m.sP.toFixed(1),'BURN',IRD.BURN.toFixed(2));
let s=''; for(let i=0;i<P.length;i+=3) s+=(i-90)+':'+P[i].toFixed(3)+' '; console.log(s);
