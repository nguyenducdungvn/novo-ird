# Ảnh mô phỏng v1.4: ống 1 có cút 90° (R=180, t=30, mỏng còn 18 px ở lưng cút), ống 2 thẳng chéo 20° (R=110, t=18),
# hố/cặn trong lòng ống 1 (đoạn thẳng). Quy ước âm bản: vật liệu dày -> giá trị cao. Ghi TIFF kiểu NOVO + đáp án JSON.
import numpy as np, json, sys
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter
sys.path.insert(0, __file__.rsplit('/',1)[0]); from mktiff_w import write as _w
rng=np.random.default_rng(3); W,H=2200,1800; mu=0.007; I0=50000.0
def poly_pipe1():
    P=[]; 
    for x in np.arange(-50,900,0.5): P.append((x,500.0,0.0))
    c=np.array([900.0,950.0]); Rb=450.0
    for a in np.arange(0,np.pi/2,0.5/Rb): P.append((c[0]+Rb*np.sin(a),c[1]-Rb*np.cos(a),a))
    for y in np.arange(950,1900,0.5): P.append((1350.0,y,np.pi/2))
    return np.array(P)
def poly_pipe2():
    a=np.deg2rad(-20); d=np.array([np.cos(a),np.sin(a)]); p0=np.array([1250.0,1850.0])
    # đi lên phải
    d=np.array([np.cos(np.deg2rad(-35)),np.sin(np.deg2rad(-35))])
    return np.array([(p0[0]+s*d[0],p0[1]+s*d[1],0.0) for s in np.arange(0,1400,0.5)])
yy,xx=np.mgrid[0:H,0:W]; pts=np.c_[xx.ravel()+0.0,yy.ravel()+0.0]
D=np.zeros(H*W)
def add_pipe(P,R,t_fn):
    tree=cKDTree(P[:,:2]); dist,idx=tree.query(pts,distance_upper_bound=R+2)
    ok=np.isfinite(dist); i=idx[ok]; seg=P[np.minimum(i+1,len(P)-1),:2]-P[np.maximum(i-1,0),:2]
    v=pts[ok]-P[i,:2]; side=np.sign(seg[:,0]*v[:,1]-seg[:,1]*v[:,0])   # +1: bên phải hướng đi
    u=dist[ok]; t=t_fn(i,side,P); r=R-t
    ch=2*np.sqrt(np.maximum(R*R-u*u,0))-2*np.sqrt(np.maximum(r*r-u*u,0))*(u<r)
    D[ok]+=mu*ch
n1=len(poly_pipe1()); P1=poly_pipe1()
def t1(i,side,P):
    a=P[i,2]; t=np.full(len(i),30.0)
    # lưng cút = phía ngoài cung (bên trái hướng đi khi rẽ phải xuống) ; mỏng ở a trong [0.5,1.0] rad
    m=(a>0.45)&(a<1.05)&(side<0); t[m]=30-12*np.sin(np.pi*(a[m]-0.45)/0.6)
    return t
add_pipe(P1,180.0,t1)
P2=poly_pipe2(); add_pipe(P2,110.0,lambda i,s,P: np.full(len(i),18.0))
D=D.reshape(H,W)
# hố (giảm vật liệu) và cặn (tăng) trong lòng ống 1 đoạn thẳng
an=[(300,520,-0.05,14,'ho'),(520,470,-0.035,20,'ho'),(700,540,+0.05,18,'can')]
for x,y,dd,s,k in an: D+=dd*np.exp(-((xx-x)**2+(yy-y)**2)/(2*s*s))
I=I0*np.exp(-D); I=gaussian_filter(I,1.2); I=I+np.sqrt(I)*1.5*rng.standard_normal(I.shape)
u=np.clip(65535-I,0,65535).astype(np.uint16)
XML='''<?xml version="1.0"?><root><imageinfo Negative="1"/><GeneralInfo GrabTime="2026-11-23T09:00:00" LastCorrectionTime="2026-11-20T22:05:55" LabelName="SIM"/><Detector SerialNumber="SIM01"/><RadiationSource SourceName="Ir-192"/><Integration Exposure="15000"/>
<group.7><Tag.1 Name="ImageType"><Data.1 Value="ORIGINAL\\PRIMARY"/></Tag.1><Tag.2 Name="SOPInstanceUID"><Data.2 Value="1.2.3.5"/></Tag.2><Tag.3 Name="ImagerPixelSpacing"><Data.3 Value="0.139\\0.139"/></Tag.3></group.7></root>'''
_w('data/SIM-BEND 1.tif',u,XML)
json.dump(dict(W=W,H=H,pipe1=dict(R=180,t=30,thin=dict(where='lung cut, goc 0.45-1.05 rad',tmin=18),bend_deg=90,Rbend=450),pipe2=dict(R=110,t=18,angle=-35),anom=an),open('data/SIM-BEND.json','w'),indent=1)
print('ok',u.min(),u.max())
