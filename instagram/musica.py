import numpy as np,sys,wave
T=float(sys.argv[1]);out=sys.argv[2];seed=int(sys.argv[3]);sr=44100;n=int(T*sr);L=np.zeros(n);R=np.zeros(n);bpm=[104,96,110][seed];b=60/bpm;rng=np.random.default_rng(seed)
ch=[[[57,60,64,67],[53,57,60,64],[48,55,60,64],[55,59,62,67]],[[50,57,60,65],[46,53,58,62],[53,57,60,65],[48,55,58,64]],[[52,59,62,67],[48,55,59,64],[55,59,62,66],[50,57,62,66]]][seed]
f=lambda m:440*2**((m-69)/12)
def add(t,x,g=1,pan=0):
    i=int(t*sr)
    if i>=n:return
    x=x[:n-i]*g;L[i:i+len(x)]+=x*(1-max(0,pan));R[i:i+len(x)]+=x*(1+min(0,pan))
def env(d,a,k): t=np.arange(int(d*sr))/sr;return t,np.minimum(1,t/a)*np.exp(-t*k)
t=0;bar=0
while t<T:
    c=ch[bar%4]
    for j,m in enumerate(c):
        x=np.arange(int(4*b*sr))/sr;e=np.sin(np.pi*np.clip(x/(4*b),0,1))**.6
        for dt in(-.12,.12): add(t,np.sin(2*np.pi*f(m+dt)*x)*e,.035,(-.4 if dt<0 else .4))
    for k in range(8):
        x,e=env(.5,.004,9);m=c[(k*3+bar)%4]+12;add(t+k*b/2,(np.sin(2*np.pi*f(m)*x)+.3*np.sin(4*np.pi*f(m)*x))*e,.07,.5*(-1)**k)
    for k in range(4):
        x,e=env(.35,.002,11);add(t+k*b,np.sin(2*np.pi*(48*x+9*(1-np.exp(-x*28))/1))*e,.34 if t>0 or k>1 else .2)
        x,e=env(.5,.01,5);add(t+k*b+b/2,np.sin(2*np.pi*f(c[0]-24)*x)*e,.16)
        x,e=env(.06,.001,70);h=rng.normal(size=len(x));h=np.diff(h,prepend=0);add(t+k*b+b/2,h*e,.035,.2)
    t+=4*b;bar+=1
S=np.stack([L,R],1);S=np.tanh(S*1.5);S*=.75/np.abs(S).max();fa=int(.9*sr);S[-fa:]*=np.linspace(1,0,fa)[:,None];S[:400]*=np.linspace(0,1,400)[:,None]
w=wave.open(out,'wb');w.setnchannels(2);w.setsampwidth(2);w.setframerate(sr);w.writeframes((S*32767).astype('<i2').tobytes());w.close()
