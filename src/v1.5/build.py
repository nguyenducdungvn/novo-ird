import sys, pathlib, datetime
d=pathlib.Path(__file__).parent
ui=(d/'ui.html').read_text(encoding='utf-8')
names=['core1.js','core2.js','core3.js','core4.js','core5.js']+[n for n in ('core6.js',) if (d/n).exists()]+['seed_18024A.js']
core='\n'.join((d/n).read_text(encoding='utf-8') for n in names)
wk=(d/'worker.js').read_text(encoding='utf-8')
assert '</script' not in core and '</script' not in wk
bd=sys.argv[2] if len(sys.argv)>2 else datetime.date.today().strftime('%d/%m/%Y')
out=ui.replace('/*CORE*/',core,1).replace('/*WORKER*/',wk,1).replace('/*BUILD_DATE*/',bd,1)
p=pathlib.Path(sys.argv[1] if len(sys.argv)>1 else 'Image Remove Deadlines.html')
p.write_text(out,encoding='utf-8'); print(p, len(out.encode('utf-8')),'bytes')
