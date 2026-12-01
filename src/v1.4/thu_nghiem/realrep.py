import asyncio, gzip, json, base64, sys
from playwright.async_api import async_playwright
APP='file:///home/claude/v12/out/Image%20Remove%20Deadlines.html'
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--allow-file-access-from-files'])
        pg=await b.new_page(viewport={'width':1400,'height':900})
        errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
        await pg.goto(APP); await pg.wait_for_timeout(300)
        for fn in sys.argv[1:]:
            d=json.loads(gzip.open(fn).read())
            res=await pg.evaluate('''async (o)=>{
              const b64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
              const rep=Object.assign({},o.rep,{A:b64(o.rep.A),B:b64(o.rep.B)});
              const im={name:o.name,info:o.info,W:o.W,H:o.H,lines:o.lines,calUsed:'on',onWall:o.onWall||[]};
              S.cal={bundle:o.bundle};
              const r={label:'Tự động giữ thành ống (v1.2)',kind:'single',metrics:o.met};
              const cv=drawReport(r,im,rep); const jpg=await canvasJpeg(cv,0.9);
              const pdf=pdfFromJpeg(jpg,cv.width,cv.height,'Bao cao '+o.name,r.label);
              let s=''; for(let i=0;i<pdf.length;i+=8192) s+=String.fromCharCode.apply(null,pdf.subarray(i,i+8192)); return btoa(s);}''', d)
            out=fn.replace('.json.gz','.pdf').split('/')[-1]; open(out,'wb').write(base64.b64decode(res)); print(out)
        print('ERR',errs); await b.close()
asyncio.run(main())
