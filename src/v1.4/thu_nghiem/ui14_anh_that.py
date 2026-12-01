import asyncio, sys
from playwright.async_api import async_playwright
APP='file:///home/claude/v14/out/v14.html'
IMG='/home/claude/real/CROP 24-V-010 2 ok_IRD.tif'
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--allow-file-access-from-files'])
        pg=await b.new_page(viewport={'width':1600,'height':950},accept_downloads=True)
        errs=[]; pg.on('pageerror',lambda e: errs.append(str(e))); pg.on('console',lambda m: errs.append('console:'+m.text) if m.type=='error' else None)
        pg.on('dialog', lambda d: (errs.append('dialog:'+d.message), asyncio.ensure_future(d.accept())))
        await pg.goto(APP); await pg.wait_for_timeout(300)
        await pg.evaluate("localStorage.setItem('ird.fold','true')"); await pg.reload(); await pg.wait_for_timeout(300)
        await pg.set_input_files('#fOpen',[IMG])
        await pg.wait_for_function("IRDAPP.S.cur && document.querySelector('#busy').style.display==='none'",timeout=60000); await pg.wait_for_timeout(800)
        async def tool(name):
            await pg.click('#bMeas'); await pg.wait_for_timeout(150); await pg.click(f'#measMenu [data-tool={name}]')
            await pg.wait_for_timeout(300); await pg.wait_for_function("document.querySelector('#busy').style.display==='none'",timeout=120000); await pg.wait_for_timeout(300)
        async def scr(x,y,pi=1):
            return await pg.evaluate(f"""(()=>{{const S=IRDAPP.S,p=S.panes[{pi}],r=p.cv.getBoundingClientRect(),v=S.view,Wc=Math.floor(r.width),Hc=Math.floor(r.height);const x0=v.cx-Wc/2/v.sc,y0=v.cy-Hc/2/v.sc;return [r.left+({x}+0.5-x0)*v.sc, r.top+({y}+0.5-y0)*v.sc];}})()""")
        await pg.evaluate("IRDAPP.S.panes.forEach(()=>{}); document.querySelector('[data-lay=\"1\"]').click()"); await pg.wait_for_timeout(300)
        await tool('pipes'); await pg.click('#mMin'); await pg.wait_for_timeout(200); await pg.screenshot(path='/home/claude/r1.png')
        await pg.click('#mMin'); print('BOX:', (await pg.inner_text('#measBox'))[:900])
        await tool('anom'); await pg.screenshot(path='/home/claude/r2.png')
        print('ANOM:', (await pg.inner_text('#measBox'))[-900:])
        await tool('point'); await pg.click('#mMin')
        for (x,y) in [(612,300),(1210,300),(612,700)]:
            await pg.evaluate(f"(()=>{{const S=IRDAPP.S;S.view={{cx:{x},cy:{y},sc:1.2}};S.panes.forEach(q=>q.view=Object.assign({{}},S.view));window.dispatchEvent(new Event('resize'));}})()"); await pg.wait_for_timeout(150)
            sx,sy=await scr(x,y,0); await pg.mouse.click(sx,sy); await pg.wait_for_timeout(800)
        await pg.evaluate("(()=>{const S=IRDAPP.S;S.view={cx:612,cy:500,sc:1.0};S.panes.forEach(q=>q.view=Object.assign({},S.view));window.dispatchEvent(new Event('resize'));})()"); await pg.wait_for_timeout(300)
        await pg.screenshot(path='/home/claude/r3.png')
        await pg.click('#mMin'); print('LIST:', (await pg.inner_text('#measBox'))[:700])
        print('LOG', (await pg.inner_text('#log'))[-900:])
        print('ERR',errs)
        await b.close()
asyncio.run(main())
