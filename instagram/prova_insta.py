"""Prova insta.py contro un finto Instagram locale."""
import json,os,re,subprocess,sys,tempfile,threading
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from datetime import datetime,timezone,timedelta
T=lambda h:(datetime.now(timezone.utc)-timedelta(hours=h)).strftime('%Y-%m-%dT%H:%M:%S+0000')
S={'media':[],'st':[],'log':[],'com':None,'dm':None,'seg':{}}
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
        elif p=='m0/comments' and S['com']:s.out({'data':S['com']})
        elif p=='1/conversations' and S['dm']:s.out({'data':S['dm']})
        elif p in S['seg']:s.out({'id':p,'is_user_follow_business':S['seg'][p]} if S['seg'][p] is not None else {'error':{'message':'consent','code':230}},200 if S['seg'][p] is not None else 400)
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
S['log'].clear();S['media']=[{'id':'m0','caption':'altro','timestamp':T(1),'permalink':'p','comments_count':3}];r=g('pubblica','u',f.name);ok('mai due insieme',r[0]==1 and not S['log'] and 'Appena uscito' in r[2])
S['media']=[{'id':'m0','caption':'a%d'%i,'timestamp':T(3+5*i),'permalink':'p','comments_count':3} for i in range(3)];r=g('pubblica','u',f.name);ok('mai quattro in un giorno',r[0]==1 and not S['log'] and 'usciti 3' in r[2]);S['media']=S['media'][:1]
S['media'][0].update(caption='Ciao #uno',timestamp=T(200));r=g('pubblica','u',f.name,'--di-nuovo');ok('mai lo stesso testo',r[0]==1 and not S['log'])
r=json.loads(g('commenti')[1]);ok('commenti: solo quelli da gestire',[x['id'] for x in r]==['k1'])
r=json.loads(g('dm')[1]);ok('dm: solo chi aspetta',[(x['utente'],x['rispondibile']) for x in r]==[('7',True),('9',False)] and r[0]['prima_volta'])
ok('dm: risponde entro 24 ore',g('dm-rispondi','7','Sì')[0]==0 and S['log'][-1]==('1/messages',{'recipient':{'id':'7'},'message':{'text':'Sì'}}))
n=len(S['log']);ok('dm: non oltre 24 ore, né a chi non ha scritto, né due volte',g('dm-rispondi','9','x')[0]==1 and g('dm-rispondi','55','x')[0]==1 and g('dm-rispondi','8','x')[0]==1 and len(S['log'])==n)
ok('nascondi e numeri',g('nascondi','k9')[0]==0 and '120' in g('numeri')[1]);ok('senza numero del profilo si ferma',subprocess.run([sys.executable,os.path.join(os.path.dirname(os.path.abspath(__file__)),'insta.py'),'chi'],env={**E,'IG_ID':'x'},capture_output=True).returncode==1);ok('errore chiaro',g('boh')[0]==1);
K=lambda i,u,x,h=1,**k:{'id':i,'text':x,'username':u,'timestamp':T(h),**k}
S['com']=[K('101','anna','LINK'),K('102','anna','link!!'),K('103','ugo','Link please'),K('104','eva','the link doesn’t work'),K('105','leo','bella'),K('106','tom','LINK',200),K('107','ida','link',1,replies={'data':[{'username':'bg'}]})]
D=lambda u,x,h=1,*prima:{'id':'d'+u,'messages':{'data':[msg('z',u,x,h),*[msg('y','1','ciao',h+1) for _ in prima]]}}
S['dm']=[D('21','Done',1,1),D('22','done!',1,1),D('23','link'),D('24','quanto costa?'),D('25','FATTO',30,1),D('26','fatto',1,1)];S['seg']={'21':True,'22':False,'23':False,'26':None};S['log'].clear()
r=json.loads(g('giro')[1]);L=S['log'];P=[b for p,b in L if p=='1/messages'];a=lambda u:[b['message']['text'] for b in P if b['recipient'].get('id')==u]
ok('giro: un DM a persona, solo a chi chiede il link',[b['recipient']['comment_id'] for b in P if 'comment_id' in b['recipient']]==['101','103'] and r['invitati']==2)
ok('giro: risposta pubblica a tutti e tre i commenti',[p for p,_ in L if p.endswith('/replies')]==['101/replies','102/replies','103/replies'])
ok('giro: link solo a chi segue',['https://' in x for x in a('21')]==[True] and not any('https://' in x for u in('22','23','26') for x in a(u)) and r['link_mandati']==1)
ok('giro: chi non segue riceve un promemoria',"doesn't look" in a('22')[0] and 'automated assistant' in a('23')[0])
ok('giro: se il controllo fallisce non manda niente',not a('26') and len(r['errori'])==1)
ok('giro: il resto resta da leggere',[c['id'] for c in r['da_leggere']['commenti']]==['104','105','106'] and [d['utente'] for d in r['da_leggere']['dm']]==['24','25'])
sys.exit(ko)
