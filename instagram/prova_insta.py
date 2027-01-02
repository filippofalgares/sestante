"""Prova insta.py contro un finto Instagram locale."""
import json,os,re,subprocess,sys,tempfile,threading
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from datetime import datetime,timezone,timedelta
T=lambda h:(datetime.now(timezone.utc)-timedelta(hours=h)).strftime('%Y-%m-%dT%H:%M:%S+0000')
S={'media':[],'st':[],'log':[]}
msg=lambda i,f,t,h:{'id':i,'from':{'id':f,'username':'u'+f},'message':t,'created_time':T(h)}
class H(BaseHTTPRequestHandler):
    def log_message(s,*a):pass
    def out(s,d,c=200):b=json.dumps(d).encode();s.send_response(c);s.end_headers();s.wfile.write(b)
    def do_GET(s):
        p=s.path.split('?')[0].strip('/')
        if p=='1':s.out({'id':'1','username':'bg'})
        elif p=='1/media':s.out({'data':S['media']})
        elif p=='c1':s.out({'status_code':S['st'].pop(0) if S['st'] else 'FINISHED','status':'x'})
        elif p=='m1':s.out({'id':'m1','permalink':'https://ig/m1','timestamp':T(0)})
        elif p=='m0/comments':s.out({'data':[{'id':'k1','text':'bello','username':'anna','timestamp':T(1)},{'id':'k2','text':'?','username':'ugo','timestamp':T(1),'replies':{'data':[{'username':'bg'}]}},{'id':'k3','text':'spam','username':'x','timestamp':T(1),'hidden':True}]})
        elif p=='1/conversations':s.out({'data':[{'id':'a','messages':{'data':[msg('2','7','è gratis?',1)]}},{'id':'b','messages':{'data':[msg('4','1','ciao',1),msg('3','8','ciao',2)]}},{'id':'c','messages':{'data':[msg('5','9','ehi',30)]}}]})
        elif p.endswith('/insights'):s.out({'data':[{'name':'views','values':[{'value':120}]}]})
        else:s.out({'error':{'message':'no','code':100}},400)
    def do_POST(s):
        b=json.loads(s.rfile.read(int(s.headers['Content-Length'])));p=s.path.strip('/');S['log'].append((p,b));s.out({'id':'c1' if p=='1/media' else 'm1'})
v=ThreadingHTTPServer(('127.0.0.1',0),H);threading.Thread(target=v.serve_forever,daemon=True).start()
E={**os.environ,'IG_BASE':f'http://127.0.0.1:{v.server_port}','IG_PAUSA':'0.05','IG_ID':'1','NO_PROXY':'127.0.0.1','no_proxy':'127.0.0.1'};ko=0
def g(*a):r=subprocess.run([sys.executable,os.path.join(os.path.dirname(os.path.abspath(__file__)),'insta.py'),*a],env=E,capture_output=True,text=True,timeout=20);return r.returncode,r.stdout,r.stderr
def ok(n,c):
    global ko;ko+=not c;print('ok ' if c else 'NO ',n)
f=tempfile.NamedTemporaryFile('w',delete=False);f.write('Ciao #uno');f.close()
S['st']=['IN_PROGRESS','IN_PROGRESS','FINISHED'];r=g('pubblica','https://x/v.mp4',f.name);ok('pubblica dopo l’attesa',r[0]==0 and [x[0] for x in S['log']]==['1/media','1/media_publish'] and S['log'][0][1]['media_type']=='REELS')
S['log'].clear();S['st']=['ERROR'];r=g('pubblica','https://x/v.mp4',f.name);ok('video rifiutato: non pubblica',r[0]==1 and len(S['log'])==1)
S['log'].clear();S['media']=[{'id':'m0','caption':'altro','timestamp':T(3),'permalink':'p','comments_count':3}];r=g('pubblica','u',f.name);ok('mai due nello stesso giorno',r[0]==1 and not S['log'] and 'già uscito' in r[2])
S['media'][0].update(caption='Ciao #uno',timestamp=T(200));r=g('pubblica','u',f.name,'--di-nuovo');ok('mai lo stesso testo',r[0]==1 and not S['log'])
r=json.loads(g('commenti')[1]);ok('commenti: solo quelli da gestire',[x['id'] for x in r]==['k1'])
r=json.loads(g('dm')[1]);ok('dm: solo chi aspetta',[(x['utente'],x['rispondibile']) for x in r]==[('7',True),('9',False)] and r[0]['prima_volta'])
ok('dm: risponde entro 24 ore',g('dm-rispondi','7','Sì')[0]==0 and S['log'][-1]==('1/messages',{'recipient':{'id':'7'},'message':{'text':'Sì'}}))
n=len(S['log']);ok('dm: non oltre 24 ore, né a chi non ha scritto, né due volte',g('dm-rispondi','9','x')[0]==1 and g('dm-rispondi','55','x')[0]==1 and g('dm-rispondi','8','x')[0]==1 and len(S['log'])==n)
ok('nascondi e numeri',g('nascondi','k9')[0]==0 and '120' in g('numeri')[1]);ok('senza numero del profilo si ferma',subprocess.run([sys.executable,os.path.join(os.path.dirname(os.path.abspath(__file__)),'insta.py'),'chi'],env={**E,'IG_ID':'x'},capture_output=True).returncode==1);ok('errore chiaro',g('boh')[0]==1);sys.exit(ko)
