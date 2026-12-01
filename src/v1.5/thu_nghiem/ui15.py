# Kiểm thử tính năng mới v1.5 qua http://localhost (giống GitHub Pages)
import asyncio, subprocess, os, re
from playwright.async_api import async_playwright
IMG='/home/claude/v14/thu_nghiem/data/SIM-BEND 1.tif'
srv=subprocess.Popen(['python3','-m','http.server','8765','-d','/home/claude/site'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
async def main():
  try:
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        ctx=await b.new_context(viewport={'width':1600,'height':950},accept_downloads=True); pg=await ctx.new_page()
        pg.on('response', lambda r: print('404:', r.url) if r.status==404 else None); errs=[]; pg.on('pageerror',lambda e: errs.append(str(e))); pg.on('console',lambda m: errs.append('console:'+m.text) if m.type=='error' else None)
        dialogs=[]; pg.on('dialog', lambda d: (dialogs.append(d.message[:80]), asyncio.ensure_future(d.accept())))
        await pg.goto('http://localhost:8765/'); await pg.wait_for_timeout(1500)
        print('SW', await pg.evaluate("navigator.serviceWorker.getRegistration().then(r=>!!r&&r.active!=null)"), 'manifest', await pg.evaluate("!!document.querySelector('link[rel=manifest]')"), 'ver', await pg.inner_text('#ver'))
        await pg.evaluate("localStorage.setItem('ird.exp',JSON.stringify({suffix:'IRD',algo:false,orig:false,where:'download',overwrite:false}))")
        async def openimg():
            await pg.set_input_files('#fOpen',[IMG]); await pg.wait_for_function("IRDAPP.S.cur && document.querySelector('#busy').style.display==='none'",timeout=60000); await pg.wait_for_timeout(500)
        async def scr(x,y,pi=0):
            return await pg.evaluate(f"""(()=>{{const S=IRDAPP.S,p=S.panes[{pi}],r=p.cv.getBoundingClientRect(),v=S.view,Wc=Math.floor(r.width),Hc=Math.floor(r.height);const x0=v.cx-Wc/2/v.sc,y0=v.cy-Hc/2/v.sc;return [r.left+({x}+0.5-x0)*v.sc, r.top+({y}+0.5-y0)*v.sc];}})()""")
        await openimg()
        # phím tắt R -> chạy
        await pg.keyboard.press('r'); await pg.wait_for_timeout(300)
        await pg.wait_for_function("document.querySelector('#busy').style.display==='none' && IRDAPP.S.results.length>=1",timeout=300000)
        print('R chạy: số kết quả', await pg.evaluate("IRDAPP.S.results.length"))
        f0=await pg.evaluate("document.querySelector('#bottom').classList.contains('fold')"); await pg.keyboard.press('t'); await pg.wait_for_timeout(200)
        print('T thu gọn đổi:', f0, '->', await pg.evaluate("document.querySelector('#bottom').classList.contains('fold')"))
        await pg.keyboard.press('m'); await pg.wait_for_timeout(200); print('M menu:', await pg.evaluate("getComputedStyle(document.querySelector('#measMenu')).display")); await pg.keyboard.press('Escape'); await pg.mouse.click(5,900)
        # cảnh báo đo trên ảnh gốc: khung 0 là ảnh gốc (sim không có line -> không cảnh báo)
        await pg.keyboard.press('p'); await pg.wait_for_timeout(300); print('P công cụ:', await pg.evaluate("1"), 'tool', await pg.evaluate("typeof MS!=='undefined'?MS.tool:'(MS không ra global)'"))
        await pg.click('#mMin')
        await pg.evaluate("(()=>{const S=IRDAPP.S;S.view={cx:300,cy:335,sc:1};S.panes.forEach(q=>q.view=Object.assign({},S.view));window.dispatchEvent(new Event('resize'));})()"); await pg.wait_for_timeout(200)
        x,y=await scr(300,335,0); await pg.mouse.click(x,y); await pg.wait_for_timeout(900)
        x,y=await scr(300,662,0); await pg.mouse.click(x,y); await pg.wait_for_timeout(900)
        print('LS keys:', await pg.evaluate("Object.keys(localStorage).filter(k=>k.startsWith('ird.meas15')).map(k=>k+' '+localStorage.getItem(k).length)"))
        # báo cáo PDF (tải về)
        await pg.click('#mMin'); await pg.wait_for_timeout(200)
        async with pg.expect_download(timeout=30000) as dl: await pg.click('#mPdf')
        d=await dl.value; await d.save_as('/home/claude/bc15.pdf'); print('PDF', d.suggested_filename)
        async with pg.expect_download(timeout=30000) as dl: await pg.click('#mCsv')
        d=await dl.value; print('CSV', d.suggested_filename)
        # lỗi toàn cục -> nhật ký
        await pg.evaluate("setTimeout(()=>{throw new Error('thu loi')},0)"); await pg.wait_for_timeout(300)
        print('log có Lỗi:', [l for l in (await pg.inner_text('#log')).split('\n') if 'thu loi' in l])
        # nơi lưu = cạnh ảnh gốc (mặc định): không có quyền thư mục -> phải tải về chứ không treo
        await pg.evaluate("localStorage.setItem('ird.exp',JSON.stringify({suffix:'IRD',algo:false,orig:false,where:'same',overwrite:false})); EXP_TEST=1")
        await pg.reload(); await pg.wait_for_timeout(1200); await openimg()
        lg=await pg.inner_text('#log'); print('Khôi phục:', [l for l in lg.split('\n') if 'Khôi phục' in l])
        await pg.click('#bMeas'); await pg.click('#measMenu [data-act=panel]'); await pg.wait_for_timeout(300)
        print('Bảng sau khôi phục:', re.findall(r'Điểm / đường đo \d+', await pg.inner_text('#measBox')))
        try:
            async with pg.expect_download(timeout=20000) as dl: await pg.click('#mCsv')
            print('CSV khi nơi lưu = cạnh ảnh gốc:', (await dl.value).suggested_filename, 'số hộp thoại:', len(dialogs), dialogs)
        except Exception as e: print('CSV same: không tải về', e, dialogs[-2:], (await pg.inner_text('#log'))[-300:])
        await pg.click('#bAbout'); await pg.wait_for_timeout(200); ab=await pg.inner_text('#aboutBody'); print('About có link v1.4:', 'mở bản trước v1.4' in ab, '| v1.5' in ab or 'v1.5' in ab); await pg.screenshot(path='/home/claude/c_about.png'); await pg.keyboard.press('Escape')
        # mất mạng: tải lại vẫn chạy
        await ctx.set_offline(True); await pg.reload(); await pg.wait_for_timeout(1500)
        print('Offline reload ver:', await pg.inner_text('#ver'))
        await ctx.set_offline(False)
        await pg.goto('http://localhost:8765/v1.4/'); await pg.wait_for_timeout(800); print('/v1.4/ ver:', await pg.inner_text('#ver'))
        print('ERR', errs)
        await b.close()
  finally: srv.terminate()
asyncio.run(main())
