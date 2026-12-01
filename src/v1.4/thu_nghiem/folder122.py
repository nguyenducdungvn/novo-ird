import asyncio, base64, os, sys, json, glob
from playwright.async_api import async_playwright
APP='file:///home/claude/v12/out/Image%20Remove%20Deadlines.html'
D='/root/data/'
async def put(pg, folder, files):  # files: [(relpath, localpath)]
    await pg.evaluate("""()=>{let i=document.querySelector('#tmpIn'); if(!i){i=document.createElement('input');i.type='file';i.multiple=true;i.id='tmpIn';document.body.appendChild(i);}}""")
    await pg.set_input_files('#tmpIn',[f[1] for f in files])
    await pg.evaluate("""async([folder,rels])=>{
      const root=await navigator.storage.getDirectory(); let d=await root.getDirectoryHandle(folder,{create:true});
      const fs=document.querySelector('#tmpIn').files;
      for(let i=0;i<fs.length;i++){ const parts=rels[i].split('/'); let dd=d; for(const p of parts.slice(0,-1)) dd=await dd.getDirectoryHandle(p,{create:true});
        const h=await dd.getFileHandle(parts[parts.length-1],{create:true}); const w=await h.createWritable(); await w.write(await fs[i].arrayBuffer()); await w.close(); }
    }""",[folder,[f[0] for f in files]])
async def listdir(pg, folder):
    return await pg.evaluate("""async(folder)=>{const root=await navigator.storage.getDirectory(); const d=await root.getDirectoryHandle(folder); const r=[];
      async function walk(h,pre){ for await (const e of h.values()){ if(e.kind==='file'){ const f=await e.getFile(); r.push([pre+e.name,f.size]); } else await walk(e,pre+e.name+'/'); } } await walk(d,''); return r;}""",folder)
async def readtext(pg, folder, name):
    return await pg.evaluate("""async([folder,name])=>{const root=await navigator.storage.getDirectory(); const d=await root.getDirectoryHandle(folder); return await (await (await d.getFileHandle(name)).getFile()).text();}""",[folder,name])
async def run_folder(pg, folder, label):
    await pg.evaluate("""async(folder)=>{const root=await navigator.storage.getDirectory(); const d=await root.getDirectoryHandle(folder); window.showDirectoryPicker=async()=>d;}""",folder)
    await pg.click('#bFolder'); await pg.click('#fdPick')
    await pg.wait_for_function("document.querySelector('#busy').style.display==='none' && document.querySelector('#fdSum').textContent.length>0",timeout=120000)
    print(f'--- {label}: before'); print(await pg.inner_text('#fdCal')); print(await pg.inner_text('#fdSum')); print(await pg.inner_text('#fdTable'))
    if await pg.is_disabled('#fdGo'): print('(không có gì để làm)'); await pg.click('#fdClose'); return
    t=await pg.evaluate('Date.now()'); await pg.click('#fdGo')
    await pg.wait_for_function("document.querySelector('#fdSum').textContent.includes('Lần sau mở lại')",timeout=900000)
    print(f'--- {label}: after {(await pg.evaluate("Date.now()")-t)/1000:.0f}s'); print(await pg.inner_text('#fdSum')); print(await pg.inner_text('#fdTable'))
    await pg.screenshot(path=f'/home/claude/v12/uitest/f_{label}.png'); await pg.click('#fdClose')
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--allow-file-access-from-files'])
        ctx=await b.new_context(viewport={'width':1600,'height':1000}); pg=await ctx.new_page(); errs=[]
        pg.on('pageerror',lambda e: errs.append(str(e))); pg.on('dialog', lambda d: asyncio.ensure_future(d.accept()))
        await pg.goto(APP); await pg.wait_for_timeout(500)
        await put(pg,'sim',[('SIM-P01 1.tif','/home/claude/v12/uitest/data/SIM-P01 1.tif'),('SIM-P01 2.tif','/home/claude/v12/uitest/data/SIM-P01 2.tif'),('SIM-P01 3.tif','/home/claude/v12/uitest/data/SIM-P01 3.tif')])
        await run_folder(pg,'sim','1-lan-dau')
        print('FILES', await listdir(pg,'sim'))
        print('LOG\n', await readtext(pg,'sim','IRD_nhat_ky.csv'))
        b64=await pg.evaluate('''async()=>{const root=await navigator.storage.getDirectory(); const d=await root.getDirectoryHandle('sim'); const a=new Uint8Array(await (await (await d.getFileHandle('SIM-P01_MER-IRD.pdf')).getFile()).arrayBuffer()); let s='';for(let i=0;i<a.length;i+=8192)s+=String.fromCharCode.apply(null,a.subarray(i,i+8192));return btoa(s);}''')
        import base64; open('/home/claude/v12/uitest/mer.pdf','wb').write(base64.b64decode(b64))
        print('ERRORS',errs); await b.close()
asyncio.run(main())
