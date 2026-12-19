#!/usr/bin/env python3
"""An original stereo score and passenger edit for the Little Ghost Park trailer.
Run node leyuan-trailer/foley.mjs first, then python3 leyuan-trailer/mix.py.
Needs ffmpeg with loudnorm, NumPy and SciPy. No downloaded loops or samples.
"""
import json
import os
from pathlib import Path
import subprocess as sp

import numpy as np
from scipy import signal, ndimage

os.chdir(Path(__file__).resolve().parent)
P = Path('audio')
qa = Path('qa')
qa.mkdir(exist_ok=True)
timeline = json.loads((P/'edit.json').read_text())
S = {shot['id']: shot['t0'] for shot in timeline['SHOTS']}
C = {cue['sfx']: cue['t'] for cue in timeline['CUES']}
beat, duration = timeline['BEAT'], timeline['DUR']
sr = 48000
n = int(duration*sr)
assert sr*duration == n
rng = np.random.default_rng(190741)
rnd = rng.uniform
tau = np.pi*2
clock = np.arange(n)/sr
strings, mallets, bass, drums, design, actors = (np.zeros((2,n),np.float32) for _ in range(6))

def db(gain):
    return 10**(gain/20)

def rms(x):
    return float(np.mean(x*x)**.5)

def level(x):
    return round(20*np.log10(max(1e-9,rms(x))),2)

def read(p):
    pcm=sp.check_output(['ffmpeg','-v','error','-i',str(p),'-ar',str(sr),'-ac','2','-f','f32le','-'])
    return np.frombuffer(pcm,dtype='<f4').reshape(-1,2).T.copy()

def write(p,y):
    assert y.shape==(2,n) and np.isfinite(y).all() and abs(y).max()<1
    sp.run(['ffmpeg','-v','error','-f','f32le','-ar',str(sr),'-ac','2','-i','pipe:0',
            '-c:a','pcm_s24le','-y',str(p)],input=np.ascontiguousarray(y.T,dtype='<f4').tobytes(),check=True)

def flt(x,lo=0,hi=0,order=2):
    if lo and hi: target,kind=[lo,hi],'bandpass'
    elif lo: target,kind=lo,'highpass'
    else: target,kind=hi,'lowpass'
    return signal.sosfilt(signal.butter(order,target,btype=kind,fs=sr,output='sos'),x)

def add(bus,time,src,gain=1,pan=0):
    i=round(time*sr)
    l=min(src.shape[-1],n-i)
    if l<=0:return
    src=src[...,:l]*gain
    pan=pan if np.isscalar(pan) else pan[:l]
    a=max(0,-i)
    bus[:,i+a:i+l]+=(src*np.array([np.sqrt(1-pan),np.sqrt(1+pan)]).reshape(2,-1))[...,a:]

def axis(d):
    return np.arange(round(sr*d))/sr

def fade(t,attack=.005,release=.01):
    return np.minimum(1,np.maximum(0,np.minimum(t/attack,(t[-1]-t)/release)))

def tone(key):
    return 440*2**((key-69)/12)

def air(t,lo,hi):
    x=flt(rng.normal(size=len(t)),lo,hi)
    return x/max(rms(x),.00001)

def curve(entries):
    t,y=zip(*entries)
    return np.interp(clock,t,y)

def box(at,key,g=.04,pan=0,weight=1,rev=False):
    # Damped metal tine, tiny key click and a slightly stretched octave.
    t=axis(2.7*weight)
    ph=tau*t*tone(key)
    x=np.sin(ph+.52*np.sin(ph*2.01)*np.exp(-t*20))*np.exp(-t/(.4*weight))
    for amp,m,dec in [(.26,2.007,.26),(.09,3.991,.15),(.087,5.38,.071),(.045,8.43,.038)]:
        x+=amp*np.sin(ph*m)*np.exp(-t/(dec*weight))
    x+=.072*air(t,1530,7550)*np.exp(-t*94)
    x*=fade(t,.0017,.17)
    if rev:add(mallets,at-t[-1],x[::-1],g,pan)
    else:add(mallets,at,x,g,pan)

def felt(at,key,g=.045,pan=0,d=3.5):
    # Rounded hammer attack, three strings, different decay per partial.
    t=axis(d); ph=tau*t*tone(key)
    env=np.exp(-t*1.05)*fade(t,.007,.42)
    x=np.sin(ph)*.52+.28*np.sin(ph*1.0019)+.2*np.sin(ph*.9978)
    for h in range(2,9):
        x+=.83/h**1.38*np.cos(ph*h*(1+.00012*h*h))*np.exp(-t*(.59*h-1))
    x+=.14*air(t,240,2460)*np.exp(-t*72)
    add(mallets,at,x*env,g,pan)

def bow(at,keys,d,g=.014,rise=.3,tail=.5):
    t=axis(d+tail)
    scale=.5-.5*np.cos(np.pi*fade(t,rise,tail))
    for j,k in enumerate(keys):
        # Small independent pitch and timing variation across the section.
        for p in [-.79,.72]:
            f=tone(k)*rnd(.994,1.006)
            ph=tau*t*f+.11*np.sin(tau*t*rnd(4.2,5.34)+rnd(0,6))+.32*np.sin(tau*t*rnd(.72,.91))
            x=sum(np.sin(ph*h+rnd(0,6))*h**-1.31 for h in range(1,9))
            x*=.86+.14*np.sin(tau*t*rnd(.38,.87)+rnd(0,6))
            add(strings,at+rnd(0,.024),x*scale,g,p*.74+rnd(-.18,.18))

def pluck(at,key,g,pan,dec=.071):
    t=axis(.51);ph=tau*t*tone(key)
    x=np.sin(ph+.51*np.sin(ph*2)*np.exp(-t*18))
    x+=.42*np.sin(2.002*ph)*np.exp(-t*12)+.26*np.sin(3*ph)*np.exp(-t*19)
    x+=.092*air(t,1090,4700)*np.exp(-t*88)
    add(mallets,at,x*fade(t,.003,.05)*np.exp(-t/dec),g,pan)

def cello(at,key,d,g,pull=.0):
    t=axis(d+.12)
    ph=tau*(tone(key)*t+pull*(1-np.exp(-t*15)))
    env=fade(t,.015,.16)*(.7+.3*np.exp(-t*4))
    x=np.sin(ph)+.42*np.sin(2*ph)+.25*np.sin(3*ph)+.12*np.sin(ph*5)*np.exp(-t*3)
    add(bass,at,env*np.tanh(x*1.2),g)

def low(at,g=.16,d=.65,pitch=59,pan=0):
    t=axis(d); phase=tau*((pitch*.88)*t+1.28*(1-np.exp(-t*38)))
    x=np.sin(phase)+.32*np.sin(phase*1.997)+.16*air(t,125,1510)*np.exp(-t*40)
    add(drums,at,x*fade(t,.002,.07)*np.exp(-t*4.2/d),g,pan)

def rim(at,g=.065,pan=0):
    for shift,k in [(0,1),(.018,.52),(.043,.24)]:
        t=axis(.25)
        x=air(t,830,6390)*.58+np.sin(tau*(176*t+.7*(1-np.exp(-t*52))))
        add(drums,at+shift,fade(t,.001,.04)*np.exp(-t*23)*x,g*k,pan)

def sweep(at,d,g,p=0,q=0,lo=95,hi=1790,peak=.44):
    t=axis(d)
    env=np.maximum(0,np.minimum(t/(d*peak),(d-t)/(d*(1-peak))))**1.85
    x=air(t,lo,hi)
    add(design,at,x*env,g,p+(q-p)*t/d)

def room(x,seconds,decay,lo,hi):
    # Decorrelation and a real pre-delay preserve the attack in the centre.
    t=axis(seconds)
    wet=np.zeros_like(x)
    for j in [0,1]:
        ir=air(t,lo,hi)*np.exp(-t*decay)*np.minimum(1,t/.038)
        ir[:round(sr*(.022+.006*j))]=0
        ir/=np.sqrt(np.sum(ir**2))
        for when,g in [(.067,.21),(.109,-.14),(.173,.19)]:
            ir[round(sr*(when+.01*j))]+=g
        wet[j,:]=signal.oaconvolve(.84*x[j]+.16*x[1-j],ir)[:n]
    return flt(wet,lo,hi).astype(np.float32)

# A four-note music box phrase over the void. Its final note is withheld
# until the wheel sequence, where the same intervals open into D major.
for off,k,p in [(.165,71,-.3),(.65,78,.25),(1.0,76,.47),(2.61,74,-.04),(3.132,66,-.4)]:
    box(off,k,.042,p,1.21)
bow(0,[54,59,62,69],3.35,.009,.83,.37)
for at in [.155,1.058,1.887,2.63,3.285]:
    low(at,.105,.35,74); low(at+.128,.07,.22,69)
t=axis(3.34)
dt=t-(C['jet']-.02)
bearing=np.tanh(dt*1.22)
freq=198-61*bearing
ph=np.cumsum(freq)*tau/sr
engine=(.28*np.sin(ph)+.126*np.sin(ph*1.993)+.076*np.sin(ph*4.104)+.48*air(t,68,318)+.19*air(t,320,1330))
add(design,0,engine*fade(t,.78,.7)*np.exp(-dt**2/.39),.11,bearing*.9)
sweep(.27,2.53,.037,-.94,.94,320,1890,.53)
sweep(3.52,.57,.025,.1,-.26,208,1170,.43)
low(S['catch']+.33,.128,.38,62)
box(S['drop']-.04,66,.023,-.32,.54,True)

# Plummet. A single orchestral swell and uneven drum answering figures.
a=S['drop']
bow(a,[47,54,59,62,66],2.70,.021,.35,.44)
cello(a,35,1.65,.116,.48)
cello(a+1.75,30,1.01,.101)
low(a,.19,1.21,48)
for i,k in enumerate([71,66,62,59,57,54,50,47]):
    pluck(a+.22+i*.213,k,.076-i*.002,.56-.15*i,.102)
for j,g in [(1.5,.12),(2.25,.098),(2.5,.146)]:
    low(a+j,g,.58,87-j*8,.2*(-1)**round(4*j))
sweep(a+.43,2.39,.047,-.72,.76,41,210,.38)
sweep(a+1.13,1.1,.032,-.31,.42,160,3750,.038)
box(S['crest']+.14,71,.048,.38)
box(S['crest']+.65,78,.042,-.22)
sweep(S['crest']+.63,.9,.052,.23,-.38,260,4630,.96)

# The roller coaster and pendulum. A 3+3+2 ostinato with an off-beat
# brush and short bass pickups. The second lap expands the high voices.
chords=[
    (35,[54,59,62,66,73]),(31,[50,55,59,62,69]),(38,[54,57,62,66,76]),
    (33,[52,57,61,64,71]),(31,[50,55,59,62,73]),(30,[49,54,58,61,68])]
for j,(root,notes) in enumerate(chords):
    at=S['plunge']+j*4*beat
    bow(at-.066,notes,1.84,.016 if j<4 else .019,.17 if j<5 else .71,.37)
    cello(at,root,.62,.138)
    cello(at+1.51*beat,root+12,.285,.09)
    cello(at+2.86*beat,root,.42,.119)
    low(at,.188,.7,58)
    if j!=5:
        low(at+1.51*beat,.131,.49,72,-.12)
        low(at+2.82*beat,.106,.47,86,.18)
        rim(at+2*beat,.073,(-1)**j*.17)
    for l,u in enumerate([0,1,2,3,4,5,6,7]):
        k=notes[[0,2,3,1,3,4,2,3][l]]
        pos=at+u*beat/2+rnd(-.007,.007)
        v=[.08,.055,.046,.093,.048,.048,.075,.044][l]
        pluck(pos,k,v,.45*(-1)**(l+j),.10)
        if j in (1,2,3,4) and l in (1,4,6):
            pluck(pos+.128,k+12,v*.72,-.21*(-1)**l,.048)
        if j<5:
            t=axis(.124);x=air(t,4100,10900)*np.exp(-t*51)*fade(t,.004,.02)
            add(drums,pos+.009,x,.017 if l%2 else .009,.66*(-1)**(l+j))
    if j in (1,3):
        rim(at+3.28*beat,.038,.49);rim(at+3.75*beat,.036,-.44)
for offset,k,g in [(0,71,1),(.5,78,1),(.87,76,.82),(1.50,74,.9),(2.56,71,.88),(3.24,69,.7),
                    (4,69,1),(4.5,76,.91),(4.87,74,.7),(5.51,73,.84),(6.54,69,.89),(7.03,76,.91),
                    (8,83,.85),(8.75,81,.77),(9.5,78,.9),(10,77,.64),(10.53,73,.66)]:
    box(S['plunge']+offset,k,.049*g,rnd(-.33,.33),.73)
# Nearfield crossovers on the bridge, upside-down roll, spray and station.
for name,d,g,p,q,l,h in [
    ('bridge',1.43,.073,-.8,.71,63,469),('roll',1.86,.054,.88,-.7,160,1800),
    ('spray',1.47,.049,-.69,.83,570,6700),('pass',2.06,.058,.93,-.9,82,480)]:
    sweep(S[name]-.09,d,g,p,q,l,h)
for offset in [.11,.34,.55,.73,.9]:
    sweep(S['bridge']+offset,.237,.046,-.73,.52,259,2319,.26)
sweep(S['pass']+.18,1.03,.071,.86,-.83,316,2830,.46)
sweep(20.32,1.63,.036,.1,-.53,150,630,.88)
box(S['corridor']-.09,67,.052,.67,.87,True)

# Hotel. Swap the last interval of the music box for a semitone; remove
# the beat entirely so that the two pistons and the approach are exposed.
a=S['corridor']
bow(a+.06,[47,48,54],4.84,.012,.71,.68)
box(a+.29,71,.032,.55,1.28)
box(a+1.03,72,.03,-.53,1.19)
cello(a+.71,35,.94,.069)
for x,p in [(.302,.82),(.64,-.82)]:
    low(S['hands']+x,.109,.51,83,p*.47)
    sweep(S['hands']+x-.083,.41,.035,-p,p,760,4350,.29)
for i in range(11):
    pos=S['bats']-.054+i*.081
    p=rnd(-.87,.84)
    sweep(pos,.168,.034,p,-p,407,2241,.32)
low(S['gate']+.408,.154,.91,58)
bow(S['gate']+.36,[59,66,72],1.65,.014,1.44,.34)
for at in [26.89,27.34,27.69,27.93]:
    low(at,.082,.25,72);low(at+.104,.044,.17,68)
sweep(S['approach']-.17,1.13,.072,-.43,.13,73,670,.88)

# Warm resolution. Keep space at 32.48 for the game's gull and align
# with the wheel's actual glass tones (G D F# B E G), then D6/9.
a=S['wheel']
for i,(start,length,k,notes) in enumerate([
    (a+.08,1.86,38,[50,54,57,62,66]),
    (S['wish'],1.89,31,[50,55,59,62,66]),
    (C['title'],2.69,38,[50,57,62,64,66,71])]):
    bow(start,notes,length,.017 if i==2 else .014,.53,1.14)
    cello(start,k,length,.069 if i<2 else .082)
    for j,key in enumerate(notes):
        felt(start+.043*j,key,.044 if j<3 else .032,rnd(-.39,.37),length+1.2)
for off,key,g,p in [
   (.19,71,.061,-.23),(.68,78,.058,.21),(1.05,76,.049,.34),
   (1.58,74,.06,-.27),(2.31,71,.05,.28),(2.79,69,.043,-.36),
   (3.22,66,.037,.03),(3.58,69,.031,.42),
   (4.11,74,.061,-.21),(4.29,78,.039,.27),(4.57,81,.033,.52),
   (5.35,76,.026,.44),(5.84,74,.039,-.31)]:
    box(a+off,key,g,p,1.44)
    felt(a+off+.011,key-12,g*.74,.19-p,2.47)
box(C['title']-.04,74,.025,.19,.97,True)
sweep(C['title']-.8,1.77,.012,-.48,.59,520,6120,.45)
low(C['title']+.012,.084,1.28,47)

# The actual field-recorded game sample sprite. Front-seat takes sit
# close to the centre, while the farther seats are darker and delayed.
recording=read('../src/sounds/riders.mp3')
clips=json.loads(Path('../src/sounds/clips.json').read_text())
def crowd(at,clip,g,p,d=None,far=False):
    start,length=clips[clip]
    if d: length=min(length,d)
    buf=recording[:,round(start*sr):round((start+length)*sr)].copy()
    t=np.arange(buf.shape[1])/sr
    buf=flt(buf,182 if far else 127,3480 if far else 7710)
    buf-=.28*flt(buf,1680,4490)
    buf*=fade(t,.022,.24 if d else .117)
    add(actors,at,buf,g,p)
    add(actors,at+.061,flt(buf,281,3120),g*.16,-p)
crowd(S['catch']+.053,'gasp',.252,-.39)
crowd(S['drop']+.016,'dive',.451,.19,2.98)
crowd(S['drop']+.45,'shout',.176,-.58,2.43,True)
crowd(S['plunge']-.38,'intake',.23,.06)
crowd(S['plunge']+.112,'liftOff',.442,-.34)
crowd(S['bridge']-.62,'crowd',.314,.49,2.98,True)
crowd(S['roll']+.047,'whoop',.418,-.32,2.37)
crowd(S['pass']-.1,'rush',.469,.29)
crowd(S['pass']+.167,'shout',.174,-.62,2.32,True)
crowd(S['inversion']+.266,'relief',.225,-.18)
crowd(S['hands']+.52,'startle',.195,-.24,far=True)
crowd(S['gate']+.508,'gasp',.228,.15)

game=read(P/'game.wav')
assert game.shape==(2,n)
# Camera cuts are also acoustic cuts. Taper the tails before discontinuities.
for name in ['crest','roll','spray','pass','inversion','corridor','wheel']:
    k=round(S[name]*sr)
    game[:,k-2352:k]*=np.linspace(1,0,2352)
    game[:,k:k+1392]*=np.linspace(0,1,1392)
game*=db(curve([(0,-4),(1.66,-3),(2.41,1),(3.65,2),(4.5,1),(5,-5.4),(7.2,-6.4),
                (7.46,-8.5),(7.55,-1),(8.71,1),(10.15,-5.5),(11.42,-7.5),(13.42,-7),
                (13.57,0),(15.52,-.4),(16.46,-3.8),(17,-4.8),(18.6,-3),(19.48,-2),
                (20.1,4),(21.71,6),(22,2.5),(23.42,4),(23.78,1),(24.66,3),(25.5,6.7),
                (26,2.2),(26.41,-.2),(26.88,2),(27.58,3.1),(28.33,-.3),(28.5,2),(30.47,1.3),
                (32.43,1.7),(32.93,1.5),(33.41,-1.4)]))
# Ambience and stereo width.
mallets*=db(curve([(0,2.7),(4,2.7),(4.5,4.4),(7.54,2.4),(8.94,2.4),(9,4.8),(20,4.8),(21.1,1.7),(28.49,1.7),(28.64,0)]))
score=flt(strings,104,7900)+flt(mallets,106,10080)
score+=room(score,2.68,2.48,183,5270)*.29
score+=flt(bass,34,1270)*db(1.65)+flt(drums,37,11500)*db(3.3)
score*=db(curve([(0,-1.3),(4.2,1.45),(7.18,1.45),(7.5,-2),(8.45,0),(9,2.5),(19,2.4),(21.58,.6),(21.99,-6),
                 (22.32,0),(28.25,-1),(28.5,-19),(28.74,1.9),(32.52,1.7),(34.73,1.4)]))
fx=flt(game,36,13530)+flt(design,44,12090)
fx+=room(design,1.23,5.1,204,5670)*.17
fx*=db(curve([(0,-1.3),(2.28,-.3),(3.77,0),(5.56,-.7),(7.5,0),(9,0),(11,-1),(13.41,-1),(15.51,0),(17.37,-.65),(19.58,0),(22,1.3),(28.36,1.4),(29,2),(32.43,3.5),(33.54,3.5)]))
actors+=room(actors,1.74,4.41,228,4840)*.25
out=fade(clock,.077,.993)
for bus in [score,fx,actors]:bus*=out
mix=flt(score+fx+actors,30,16200)
# Soft knee on the stereo bus, then a linked look-ahead limiter.
mix=np.tanh(mix*.99)
def measure(x):
    a=sp.run(['ffmpeg','-hide_banner','-nostats','-f','f32le','-ar',str(sr),'-ac','2','-i','pipe:0','-af',
              'loudnorm=I=-15:TP=-1.5:LRA=11:print_format=json','-f','null','-'],
             input=np.ascontiguousarray(x.T,dtype='<f4').tobytes(),capture_output=True,check=True)
    s=a.stderr.decode()
    return {k[6:]:float(v) for k,v in json.loads(s[s.rfind('{'):s.rfind('}')+1]).items() if k.startswith('input_')}

def limit(raw,boost):
    x=raw*db(boost)
    # Gain curve sampled at 1 kHz then interpolated, for equal channel gain.
    peak=np.max(abs(x).reshape(2,-1,48),axis=(0,2))
    peak=ndimage.maximum_filter1d(peak,17,mode='nearest')
    gain=np.minimum(1,db(-2.16)/np.maximum(peak,.00001))
    held=np.minimum.accumulate(np.log(gain)-np.arange(len(gain))*.0032)
    gain=np.exp(held+np.arange(len(gain))*.0032)
    coeff=ndimage.gaussian_filter1d(gain,2.06)
    return x*np.interp(clock*1000,np.arange(len(gain)),coeff),round(20*np.log10(gain.min()),2)
boost=-15-measure(mix)['i']
for _ in range(3):
    master,reduction=limit(mix,boost)
    result=measure(master)
    print('Program',result,'gain',round(boost,3),'peak reduction',reduction)
    if abs(result['i']+15)<.09: break
    boost+=-15-result['i']
assert abs(result['i']+15)<.24 and result['tp']<=-1.5
write(P/'final.wav',master)
# Unmastered stems share the same gain and can be summed together.
for key,bus in [('score',score),('effects',fx),('passengers',actors)]:
    write(P/(key+'.wav'),bus*.72)
rows=[]
for s in timeline['SHOTS']:
    segment=slice(round(sr*s['t0']),round(sr*s['t1']))
    row={'id':s['id'],'from':s['t0'],'to':s['t1']}
    for k,v in [('music',score),('effects',fx),('riders',actors),('master',master)]:
        row[k]=level(v[:,segment])
    rows.append(row)
    print('{id:12}  music {music:6}  fx {effects:6}  riders {riders:6}  mixed {master:6}'.format(**row))
stats={'duration':duration,'sample_rate':sr,'samples_per_channel':n,'loudnorm':result,'max_reduction_db':reduction,
       'lr_correlation':round(np.corrcoef(master)[0,1],3),'rms_dbfs':rows}
(qa/'mix.json').write_text(json.dumps(stats,indent=2))
