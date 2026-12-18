# Genera le icone dell'app iOS (chiara, scura, tinted) e lo splash con le onde
# dello sfondo del sito (src/components/backgroundPattern.tsx) e il logo.
# Uso: python3 scripts/make-app-icons.py resources  (richiede Pillow)
import math, sys
from PIL import Image, ImageDraw
Image.MAX_IMAGE_PIXELS=None
WAVES=[(0.1,22,0.007,0.0,0.014),(0.22,18,0.011,1.2,0.012),(0.35,30,0.006,2.5,0.016),(0.5,26,0.009,0.8,0.013),(0.63,20,0.013,3.1,0.018),(0.76,28,0.008,1.8,0.012),(0.88,16,0.012,4.2,0.015)]
logo=Image.open('public/logo-lacco.png').convert('RGBA'); logo=logo.crop(logo.getbbox())
alpha_logo=logo.split()[3]
def render(size, dark, t=70, vw=300, logo_frac=0.62, ss=2):
    S=size*ss
    bg=(0,0,0,255) if dark else (255,255,255,255)
    img=Image.new('RGBA',(S,S),bg)
    layer=Image.new('RGBA',(S,S),(0,0,0,0)); d=ImageDraw.Draw(layer)
    k=S/vw
    col=(255,255,255,int(255*0.32)) if dark else (0,0,0,int(255*0.22))
    for baseY,amp,freq,phase,speed in WAVES:
        pts=[]
        for xv in range(0,vw+3,2):
            p=math.sin(xv*freq)*amp*math.sin(t*speed+phase)
            s2=math.sin(xv*freq*1.7+0.5)*amp*0.3*math.cos(t*speed*0.6+phase+2.1)
            y=baseY*vw+p+s2
            pts.append((xv*k,y*k))
        d.line(pts,fill=col,width=max(1,int(2.4*k)),joint='curve')
    img=Image.alpha_composite(img,layer)
    fg=(255,255,255,255) if dark else (0,0,0,255)
    l=Image.new('RGBA',logo.size,fg); l.putalpha(alpha_logo)
    s=int(S*logo_frac); l=l.copy(); l.thumbnail((s,s),Image.LANCZOS)
    img.alpha_composite(l,((S-l.size[0])//2,(S-l.size[1])//2))
    return img.resize((size,size),Image.LANCZOS).convert('RGB')
out=sys.argv[1]
render(1024,False).save(f'{out}/icon-light.png')
render(1024,True).save(f'{out}/icon-dark.png')
render(1024,True).convert('L').convert('RGB').save(f'{out}/icon-tinted.png')
# splash 2732 (dark, logo smaller)
render(2732,True,logo_frac=0.22,ss=1).save(f'{out}/splash.png')
# preview side by side with iOS-like rounded mask
prev=Image.new('RGB',(700,340),(200,200,205))
for i,n in enumerate(['icon-light','icon-dark']):
    im=Image.open(f'{out}/{n}.png').resize((300,300),Image.LANCZOS)
    m=Image.new('L',(300,300),0); ImageDraw.Draw(m).rounded_rectangle((0,0,299,299),radius=67,fill=255)
    prev.paste(im,(30+i*360,20),m)
prev.save(f'{out}/preview.png')
