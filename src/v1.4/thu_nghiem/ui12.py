import asyncio, sys
from playwright.async_api import async_playwright
APP='file:///home/claude/v12/out/Image%20Remove%20Deadlines.html'
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--allow-file-access-from-files'])
        pg=await b.new_page(viewport={'width':1600,'height':1000},accept_downloads=True)
        errs=[]; pg.on('pageerror',lambda e: errs.append(str(e))); pg.on('console',lambda m: errs.append('console:'+m.text) if m.type=='error' else None)
        pg.on('dialog', lambda d: asyncio.ensure_future(d.accept()))
        await pg.goto(APP); await pg.wait_for_timeout(300)
        await pg.evaluate("localStorage.setItem('ird.exp',JSON.stringify({suffix:'IRD',algo:false,orig:false,where:'download',overwrite:true})); localStorage.setItem('ird.algSel',JSON.stringify(['auto','auto11','gain']))")
        await pg.reload(); await pg.wait_for_timeout(300)
        await pg.set_input_files('#fOpen',['data/SIM-P01 1.tif'])
        await pg.wait_for_function("document.querySelectorAll('#lines tbody tr').length>0",timeout=60000); await pg.wait_for_timeout(300)
        print('lines:',await pg.eval_on_selector_all('#lines tbody tr','r=>r.map(x=>x.innerText.replace(/\\s+/g," ")).join(" | ")'))
        print('pipe:',await pg.inner_text('#pipeInfo'))
        await pg.screenshot(path='shot1.png')
        await pg.click('#bRun')
        await pg.wait_for_function("document.querySelector('#busy').style.display==='none' && document.querySelectorAll('#scores tbody tr').length>=3",timeout=300000)
        print(await pg.inner_text('#scores'))
        await pg.screenshot(path='shot2.png')
        async with pg.expect_download(timeout=120000) as dl:
            await pg.click('#bReport')
        d=await dl.value; await d.save_as('rep.pdf'); print('pdf',d.suggested_filename)
        # xuất kèm pdf
        await pg.click('#bExport'); await pg.wait_for_timeout(300)
        async with pg.expect_download(timeout=120000) as dl2:
            await pg.click('#exGo')
        print('exp',(await dl2.value).suggested_filename)
        await pg.wait_for_timeout(3000)
        print('log:',(await pg.inner_text('#log'))[-600:])
        print('ERR',errs)
        await b.close()
asyncio.run(main())
