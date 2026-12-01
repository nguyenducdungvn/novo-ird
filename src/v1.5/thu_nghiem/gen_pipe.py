# Tao anh ong mo phong (raw ADU, am ban quy uoc: lieu cao = gia tri cao) co line loi, kem dap an.
import numpy as np, json, sys
from scipy.ndimage import gaussian_filter, map_coordinates
rng=np.random.default_rng(int(sys.argv[2]) if len(sys.argv)>2 else 1)
name=sys.argv[1] if len(sys.argv)>1 else 'pipeA'
tilt=float(sys.argv[3]) if len(sys.argv)>3 else 0.0     # do nghieng truc ong (do)
W,H=2000,1400; yc=700.0; R=400.0; r=340.0
mu_s=0.0070; mu_w=0.0014; mu_d=0.0040; I0=50000.0
yL=yc+180.0           # muc chat long (anh y tang xuong duoi)
xs=np.arange(0,W,4); ys=np.arange(H)+0.5
zs=np.arange(-R,R,0.5)+0.25
def prof(x):
    Y=(ys-yc)[:,None]; Z=zs[None,:]
    rho=np.sqrt(Y*Y+Z*Z); ang=np.arctan2(Z,Y)   # ang=0 huong xuong (day ong), pi huong len
    steel=(rho<=R)&(rho>=r)
    # an mon trong: dinh ong (12h, Y<0) doan x 800-950, sau toi 22 px
    if 800<=x<=950:
        d=22*np.sin(np.pi*(x-800)/150)
        top=np.abs(np.abs(ang)-np.pi)<0.45
        steel&=~(top&(rho<r+d))
    # an mon ngoai mat ben 3h (huong chum tia), lo tron tai x=1400, y=-100: giam thep
    dx=x-1400
    if abs(dx)<60:
        dd=18*np.sqrt(max(0,1-(dx/60)**2))
        pit=(Z>0)&(rho>R-dd)&(np.abs(Y+100)<np.sqrt(max(0,60**2-dx*dx)))
        steel&=~pit
    water=(rho<r)&(Y>yL-yc)
    # cau can o day ong: day thay doi theo x
    dep_t=8+25*np.exp(-((x-1100)/250)**2)
    dep=(rho<r)&(rho>r-dep_t)&(np.abs(ang)<0.9)
    water&=~dep
    L_s=steel.sum(1)*0.5; L_w=water.sum(1)*0.5; L_d=dep.sum(1)*0.5
    return L_s,L_w,L_d
P=np.array([np.stack(prof(x)) for x in xs])   # (nx,3,H)
mu=np.array([mu_s,mu_w,mu_d])
att=np.einsum('xkh,k->hx',P,mu)
# noi suy ve full x
lin=np.exp(-att)
full=np.empty((H,W))
for i in range(H): full[i]=np.interp(np.arange(W),xs,lin[i])
if tilt:
    t=np.deg2rad(tilt); X,Y=np.meshgrid(np.arange(W),np.arange(H))
    Yr=yc+(Y-yc)*np.cos(t)-(X-W/2)*np.sin(t)
    full=map_coordinates(full,[Yr,X],order=1,mode='nearest')
I=I0*full*(1+0.6*(1-full))           # buildup don gian
I+=0.04*I0*gaussian_filter(full,60)   # tan xa
I*=1+0.03*np.cos(np.arange(W)/W*np.pi)[None,:]   # khong deu nhe
I=gaussian_filter(I,1.1)              # nhoe detector
truth=I.copy()
n=rng.standard_normal((H,W)); n=gaussian_filter(n,0.7); n/=n.std()
I=I*(1+0.012*np.sqrt(I0/np.maximum(I,200))*n)
# line loi (hang = 'h', cot = 'v') - toa do theo anh
ri=int(round(yc-r)); ro=int(round(yc-R)); rb=int(round(yc+r)); rbo=int(round(yc+R))
L=[ dict(dir='h',a=ri-1,b=ri+1,kind='gain',g=0.85,note='tiep tuyen trong thanh tren'),
    dict(dir='h',a=ri-30,b=ri-29,kind='gain',g=0.92,note='giua thanh tren'),
    dict(dir='h',a=rbo-3,b=rbo-1,kind='dead',g=0.0,note='mep ngoai thanh duoi'),
    dict(dir='h',a=rb+5,b=rb+8,kind='dead',g=0.0,note='trong thanh duoi'),
    dict(dir='h',a=700,b=704,kind='gain',g=1.10,note='giua long ong'),
    dict(dir='h',a=int(yL)+1,b=int(yL)+2,kind='gain',g=0.93,note='sat muc chat long'),
    dict(dir='h',a=150,b=151,kind='gain',g=0.95,note='nen'),
    dict(dir='v',a=600,b=602,kind='gain',g=0.80,note='cot cat ngang ong'),
    dict(dir='v',a=1250,b=1252,kind='dead',g=0.0,note='cot chet cat ngang ong')]
M=np.zeros((H,W),np.uint8)
for l in L:
    sl=(slice(l['a'],l['b']+1),slice(None)) if l['dir']=='h' else (slice(None),slice(l['a'],l['b']+1))
    if l['kind']=='dead': I[sl]=2500+80*rng.standard_normal(I[sl].shape)
    else:
        gp=l['g']*(1+0.01*np.cos(np.arange(I[sl].size).reshape(I[sl].shape)*0.0007))
        I[sl]=I[sl]*gp
    M[sl]=1
u=np.clip(I,0,65535).astype(np.uint16)
u.tofile(f'sim/{name}.u16'); truth.astype(np.float32).tofile(f'sim/{name}_truth.f32'); M.tofile(f'sim/{name}_mask.u8')
geo=dict(W=W,H=H,yc=yc,R=R,r=r,yL=yL,tilt=tilt,pitch=0.14,lines=L,
         walls=dict(top=dict(outer=yc-R,inner=yc-r),bottom=dict(outer=yc+R,inner=yc+r)),
         corrosion=[dict(type='trong',x=[800,950],depth_px=22,wall='top'),dict(type='ngoai',x=1400,y=yc-100,depth_px=18)])
json.dump(geo,open(f'sim/{name}.json','w'),indent=1)
from PIL import Image
v=np.log(np.maximum(u,1).astype(float)); lo,hi=np.percentile(v,[0.5,99.5])
Image.fromarray((np.clip((v-lo)/(hi-lo),0,1)*255).astype(np.uint8)).resize((W//2,H//2)).save(f'sim/{name}.png')
print('ok',name,u.min(),u.max())
