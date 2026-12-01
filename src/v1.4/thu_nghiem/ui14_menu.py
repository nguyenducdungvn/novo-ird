import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--allow-file-access-from-files'])
        pg=await b.new_page(viewport={'width':1600,'height':950})
        await pg.goto('file:///home/claude/v14/out/v14.html'); await pg.wait_for_timeout(300)
        await pg.set_input_files('#fOpen',['/home/claude/v14/thu_nghiem/data/SIM-BEND 1.tif'])
        await pg.wait_for_function("IRDAPP.S.cur && document.querySelector('#busy').style.display==='none'",timeout=60000); await pg.wait_for_timeout(500)
        await pg.click('#bMeas'); await pg.wait_for_timeout(200); await pg.screenshot(path='/home/claude/menu.png')
        await b.close()
asyncio.run(main())
