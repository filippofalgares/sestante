#!/usr/bin/env python3
"""Gestisce il profilo con l'API ufficiale di Instagram. Il codice di accesso non passa da qui:
lo aggiunge la rete dell'ambiente alle richieste verso graph.facebook.com (API Instagram con Unified login).
Il numero del profilo sta in profilo.json oppure nella variabile IG_ID.
Uso: insta.py chi | media | pubblica URL FILE_TESTO [--di-nuovo] | commenti | rispondi ID TESTO | nascondi ID | dm | dm-rispondi ID_UTENTE TESTO | segue ID_UTENTE | giro | numeri
giro: chi commenta LINK riceve un DM; chi poi segue la pagina e scrive DONE riceve il link. Il resto lo elenca in "da_leggere"."""
import json,os,re,sys,time,urllib.error,urllib.parse,urllib.request
from datetime import datetime,timezone,timedelta
B=os.environ.get('IG_BASE','https://graph.facebook.com').rstrip('/');P=float(os.environ.get('IG_PAUSA','10'))
class Errore(Exception):pass
def profilo():
    i=os.environ.get('IG_ID')
    if not i:
        try:i=json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'profilo.json')))['id']
        except (OSError,KeyError,ValueError):raise Errore('Manca il numero del profilo: scrivilo in profilo.json come {"id": "..."}')
    if not str(i).isdigit():raise Errore('Numero del profilo non valido')
    return str(i)
def api(m,p,**k):
    k={a:b for a,b in k.items() if b is not None};d=None;u=f'{B}/{p}';h={'Accept':'application/json'}
    if m=='GET':u+='?'+urllib.parse.urlencode(k) if k else ''
    else:d=json.dumps(k).encode();h['Content-Type']='application/json'
    try:
        with urllib.request.urlopen(urllib.request.Request(u,d,h,method=m),timeout=30) as r:return json.load(r)
    except urllib.error.HTTPError as e:
        t=e.read().decode(errors='replace')
        try:x=json.loads(t)['error'];t=f"{x.get('message')} (codice {x.get('code')})"
        except Exception:t=t[:300]
        raise Errore(f'{m} {p}: {e.code} {t}')
    except urllib.error.URLError as e:raise Errore(f'{m} {p}: rete, {e.reason}')
def io():return api('GET',profilo(),fields='id,username,followers_count,media_count')
def media(n=10):return api('GET',profilo()+'/media',fields='id,caption,media_type,permalink,timestamp,like_count,comments_count',limit=n).get('data',[])
def tutte(p,pagine=5,**k):
    o=[]
    for _ in range(pagine):
        r=api('GET',p,**k);o+=r.get('data',[]);g=r.get('paging') or {};a=(g.get('cursors') or {}).get('after')
        if not g.get('next') or not a:break
        k['after']=a
    return o
def quando(t):return datetime.strptime(t,'%Y-%m-%dT%H:%M:%S%z')
def taglia(t,n):
    t=t.strip()
    if not t:raise Errore('Testo vuoto')
    if len(t)>n:raise Errore(f'Testo troppo lungo: {len(t)} su {n}')
    return t
def pubblica(url,testo,forza=False):
    testo=taglia(testo,2200)
    if testo.count('#')>30:raise Errore('Troppi hashtag')
    # mai lo stesso testo; tra due reel almeno 2 ore e non più di 3 in un giorno
    M=media(100);ora=datetime.now(timezone.utc)
    for m in M:
        if (m.get('caption') or '').strip()==testo:raise Errore('Testo già pubblicato: '+m['permalink'])
        if not forza and ora-quando(m['timestamp'])<timedelta(hours=2):raise Errore('Appena uscito: '+m['permalink'])
    if not forza and sum(ora-quando(m['timestamp'])<timedelta(hours=22) for m in M)>=3:raise Errore('Oggi ne sono già usciti 3')
    c=api('POST',profilo()+'/media',media_type='REELS',video_url=url,caption=testo,share_to_feed=True)['id']
    for _ in range(30):
        s=api('GET',c,fields='status_code,status')
        if s['status_code']=='FINISHED':break
        if s['status_code'] in('ERROR','EXPIRED'):raise Errore('Video rifiutato: '+str(s.get('status')))
        time.sleep(P)
    else:raise Errore('Video ancora in lavorazione, non pubblicato. Contenitore '+c)
    i=api('POST',profilo()+'/media_publish',creation_id=c)['id'];return api('GET',i,fields='id,permalink,timestamp')
def commenti():
    mio=io()['username'];o=[]
    for m in media(30):
        if not m.get('comments_count'):continue
        for c in tutte(m['id']+'/comments',fields='id,text,username,timestamp,hidden,replies{username}',limit=50):
            if c.get('username')==mio or c.get('hidden') or any(r.get('username')==mio for r in c.get('replies',{}).get('data',[])):continue
            o.append({'id':c['id'],'da':c.get('username'),'testo':c.get('text'),'quando':c['timestamp'],'reel':m['permalink']})
    return o
def dm():
    """Solo chi aspetta una risposta: ultimo messaggio suo, arrivato da meno di 24 ore."""
    mio=profilo();nome=io()['username'];o=[];mia=lambda x:str(x['from'].get('id'))==mio or x['from'].get('username')==nome
    for c in tutte(profilo()+'/conversations',platform='instagram',fields='id,updated_time,messages.limit(8){id,from,message,created_time}',limit=25):
        L=sorted(c.get('messages',{}).get('data',[]),key=lambda x:x['created_time'])
        if not L or mia(L[-1]):continue
        eta=datetime.now(timezone.utc)-quando(L[-1]['created_time'])
        o.append({'utente':L[-1]['from']['id'],'nome':L[-1]['from'].get('username'),'rispondibile':eta<timedelta(hours=24),'prima_volta':not any(mia(x) for x in L),'messaggi':[{'da':'io' if mia(x) else 'utente','testo':x.get('message','')} for x in L]})
    return o
LINK='https://filippofalgares.github.io/sestante/'
CHIEDI="Hi! I'm Blackglass's automated assistant. To get the link, follow @blackglass.app, then reply DONE here: I'll check and send it. I usually reply within an hour, 8am to 11pm Italian time."
ANCORA="It doesn't look like you follow @blackglass.app yet. Once you do, reply DONE again and I'll check."
ECCO="Thank you! Here's Blackglass: "+LINK+"\nIt opens in your browser and it's free. You'll see sample data at first: for real-time prices, tap \"Add your keys\" and follow the steps. Never send your keys to anyone, not even here.\nThis is an automated assistant: if you have questions, just ask."
PUBBLICA=["Just sent you a DM. If you don't see it, check your message requests.","Done! The message is in your DMs, or in your requests.","Message sent! Check your DMs and requests.","I replied in private: look in your DMs or requests."]
parole=lambda t:re.findall(r"[a-zà-ÿ']+",(t or '').lower().replace('’',"'"))
def chiede(t,chiavi):
    # solo richieste brevi: "il link non funziona" resta da leggere
    w=parole(t);return 0<len(w)<=5 and not {'non','not',"doesn't","don't","isn't","won't","can't"}&set(w) and any(x in chiavi for x in w)
def segue(u):return api('GET',u,fields='username,is_user_follow_business').get('is_user_follow_business') is True
def scrivi(dest,testo):return api('POST',profilo()+'/messages',recipient=dest,message={'text':taglia(testo,1000)})
def giro():
    o={'invitati':0,'link_mandati':0,'non_seguono_ancora':0,'da_leggere':{'commenti':[],'dm':[]},'errori':[]};visti=set()
    for c in commenti():
        if not chiede(c['testo'],('link',)) or datetime.now(timezone.utc)-quando(c['quando'])>timedelta(days=7):o['da_leggere']['commenti'].append(c);continue
        try:
            # un solo DM a persona per giro; la risposta pubblica segna il commento come già gestito
            if c['da'] not in visti:scrivi({'comment_id':c['id']},CHIEDI);o['invitati']+=1;visti.add(c['da'])
            api('POST',c['id']+'/replies',message=PUBBLICA[int(c['id'][-4:],36)%4])
        except Errore as e:o['errori'].append(f"commento {c['id']}: {e}")
    for d in dm():
        t=d['messaggi'][-1]['testo']
        if not d['rispondibile'] or not chiede(t,('link','done','followed','following','fatto','seguo')):o['da_leggere']['dm'].append(d);continue
        try:
            if segue(d['utente']):scrivi({'id':d['utente']},ECCO);o['link_mandati']+=1
            else:scrivi({'id':d['utente']},CHIEDI if d['prima_volta'] else ANCORA);o['non_seguono_ancora']+=1
        except Errore as e:o['errori'].append(f"dm {d['utente']}: {e}")
    return o
def numeri():
    o=[]
    for m in media(14):
        try:v={x['name']:x['values'][0]['value'] for x in api('GET',m['id']+'/insights',metric='views,reach,likes,comments,shares,saved').get('data',[])}
        except Errore as e:v={'errore':str(e)}
        o.append({'reel':(m.get('caption') or '')[:50],'data':m['timestamp'][:10],**v})
    return o
def main(a):
    c=a[0] if a else ''
    if c=='chi':return io()
    if c=='media':return media()
    if c=='pubblica':return pubblica(a[1],open(a[2],encoding='utf8').read(),'--di-nuovo' in a)
    if c=='commenti':return commenti()
    if c=='rispondi':return api('POST',a[1]+'/replies',message=taglia(a[2],1000))
    if c=='nascondi':return api('POST',a[1],hide=True)
    if c=='dm':return dm()
    if c=='dm-rispondi':
        u=next((x for x in dm() if str(x['utente'])==a[1]),None)
        if not u:raise Errore('Nessun messaggio in attesa da questo utente')
        if not u['rispondibile']:raise Errore('Sono passate più di 24 ore: Instagram non permette la risposta')
        return api('POST',profilo()+'/messages',recipient={'id':a[1]},message={'text':taglia(a[2],1000)})
    if c=='segue':return segue(a[1])
    if c=='giro':return giro()
    if c=='numeri':return numeri()
    raise Errore(__doc__)
if __name__=='__main__':
    try:print(json.dumps(main(sys.argv[1:]),ensure_ascii=False,indent=1))
    except (Errore,IndexError) as e:print('ERRORE',e,file=sys.stderr);sys.exit(1)
