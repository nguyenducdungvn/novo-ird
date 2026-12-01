import asyncio, sys
from playwright.async_api import async_playwright
APP='file:///home/claude/v15/out/v15.html'
IMG=sys.argv[1] if len(sys.argv)>1 else '/home/claude/v14/thu_nghiem/data/SIM-BEND 1.tif'
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--allow-file-access-from-files'])
        pg=await b.new_page(viewport={'width':1600,'height':950},accept_downloads=True)
        errs=[]; pg.on('pageerror',lambda e: errs.append(str(e))); pg.on('console',lambda m: errs.append('console:'+m.text) if m.type=='error' else None)
        pg.on('dialog', lambda d: (errs.append('dialog:'+d.message), asyncio.ensure_future(d.accept())))
        await pg.goto(APP); await pg.wait_for_timeout(300)
        await pg.evaluate("localStorage.setItem('ird.algSel',JSON.stringify(['auto'])); localStorage.setItem('ird.fold','true');localStorage.setItem('ird.exp',JSON.stringify({suffix:'IRD',algo:false,orig:false,where:'download',overwrite:false}))"); await pg.reload(); await pg.wait_for_timeout(300)
        await pg.set_input_files('#fOpen',[IMG])
        await pg.wait_for_function("document.querySelectorAll('#lines tbody tr').length>=0 && IRDAPP.S.cur",timeout=60000); await pg.wait_for_timeout(800)
        await pg.click('#bRunTop')
        await pg.wait_for_function("document.querySelector('#busy').style.display==='none' && IRDAPP.S.results.length>=1",timeout=300000); await pg.wait_for_timeout(300)
        async def tool(name):
            await pg.click('#bMeas'); await pg.wait_for_timeout(150); await pg.click(f'#measMenu [data-tool={name}]')
            await pg.wait_for_timeout(300); await pg.wait_for_function("document.querySelector('#busy').style.display==='none'",timeout=120000); await pg.wait_for_timeout(300)
        await pg.screenshot(path='/home/claude/c0.png')
        await tool('pipes'); await pg.screenshot(path='/home/claude/c1.png')
        print('BOX pipes:', (await pg.inner_text('#measBox'))[:900])
        await tool('anom'); await pg.screenshot(path='/home/claude/c2.png')
        print('BOX anom:', (await pg.inner_text('#measBox'))[-700:])
        # chuyển khung 2 về kết quả, đo điểm
        async def scr(x,y,pi=1):
            return await pg.evaluate(f"""(()=>{{const S=IRDAPP.S,p=S.panes[{pi}],r=p.cv.getBoundingClientRect(),v=S.view,Wc=Math.floor(r.width),Hc=Math.floor(r.height);const x0=v.cx-Wc/2/v.sc,y0=v.cy-Hc/2/v.sc;return [r.left+({x}+0.5-x0)*v.sc, r.top+({y}+0.5-y0)*v.sc];}})()""")
        await pg.evaluate("(()=>{const S=IRDAPP.S;S.panes[1].src={img:S.cur.id,key:S.results[0].key};})()")
        await tool('point'); await pg.click('#mMin'); await pg.wait_for_timeout(100)
        await pg.evaluate("(()=>{const S=IRDAPP.S;S.view={cx:1100,cy:700,sc:0.9};S.panes.forEach(q=>q.view=Object.assign({},S.view));})()"); await pg.keyboard.press('f') if False else None
        await pg.evaluate("window.dispatchEvent(new Event('resize'))"); await pg.wait_for_timeout(200)
        for (x,y) in [(1881,1531),(1329,500),(300,335)]:
            await pg.evaluate(f"(()=>{{const S=IRDAPP.S;S.view={{cx:{x},cy:{y},sc:0.9}};S.panes.forEach(q=>q.view=Object.assign({{}},S.view));window.dispatchEvent(new Event('resize'));}})()"); await pg.wait_for_timeout(150)
            sx,sy=await scr(x,y); await pg.mouse.click(sx,sy); await pg.wait_for_timeout(700)
        # đoạn cắt ngang thành trên (ống 1 đoạn thẳng, thành trên y 320-350) và đường dọc thành
        await tool('draw'); await pg.click('#mMin'); await pg.wait_for_timeout(100)
        await pg.evaluate("(()=>{const S=IRDAPP.S;S.view={cx:500,cy:420,sc:1.0};S.panes.forEach(q=>q.view=Object.assign({},S.view));window.dispatchEvent(new Event('resize'));})()"); await pg.wait_for_timeout(150)
        a=await scr(560,290); bb=await scr(565,400)
        await pg.mouse.move(*a); await pg.mouse.down(); await pg.mouse.move((a[0]+bb[0])/2,(a[1]+bb[1])/2,steps=4); await pg.mouse.move(*bb,steps=4); await pg.mouse.up(); await pg.wait_for_timeout(900)
        a=await scr(120,335); await pg.mouse.move(*a); await pg.mouse.down()
        for x in range(140,840,20): s=await scr(x,335+3*((x//100)%2)); await pg.mouse.move(*s,steps=2)
        await pg.mouse.up(); await pg.wait_for_timeout(1500)
        await pg.evaluate("(()=>{const S=IRDAPP.S;S.view={cx:1100,cy:900,sc:0.42};S.panes.forEach(q=>q.view=Object.assign({},S.view));window.dispatchEvent(new Event('resize'));})()"); await pg.wait_for_timeout(300)
        await pg.click('#mMin'); await pg.wait_for_timeout(100); await pg.screenshot(path='/home/claude/c3.png')
        print('BOX list:', (await pg.inner_text('#measBox'))[:1400])
        async with pg.expect_download(timeout=20000) as dl:
            await pg.click('#mCsv')
        d=await dl.value; await d.save_as('/home/claude/do15.csv'); print('csv',d.suggested_filename)
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(200)
        print('tool after esc', await pg.evaluate("1"))
        print('LOG', (await pg.inner_text('#log'))[-1500:])
        print('ERR',errs)
        await b.close()
asyncio.run(main())
