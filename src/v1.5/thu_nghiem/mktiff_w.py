import numpy as np, struct, sys
def write(path, u16, xml):
    H,W=u16.shape; data=u16.astype('<u2').tobytes(); xb=xml.encode('utf-8')+b'\0'
    tags=[(256,3,1,W),(257,3,1,H),(258,3,1,16),(259,3,1,1),(262,3,1,1),(273,4,1,8),(277,3,1,1),(278,3,1,H),(279,4,1,len(data)),(51151,2,len(xb),None)]
    ifd=8+len(data); ext=ifd+2+12*len(tags)+4
    out=bytearray(b'II*\0'+struct.pack('<I',ifd)); out+=data; out+=struct.pack('<H',len(tags))
    for t,ty,c,v in tags:
        if v is None: out+=struct.pack('<HHII',t,ty,c,ext)
        elif ty==3: out+=struct.pack('<HHIHH',t,ty,c,v,0)
        else: out+=struct.pack('<HHII',t,ty,c,v)
    out+=struct.pack('<I',0); out+=xb; open(path,'wb').write(out)
