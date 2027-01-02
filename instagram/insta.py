#!/usr/bin/env python3
"""Gestisce il profilo con l'API ufficiale di Instagram. Il codice di accesso non passa da qui:
lo aggiunge la rete dell'ambiente alle richieste verso graph.facebook.com (API Instagram con Unified login).
Il numero del profilo sta in profilo.json oppure nella variabile IG_ID.
Uso: insta.py chi | media | pubblica URL FILE_TESTO [--di-nuovo] | commenti | rispondi ID TESTO | nascondi ID | dm | dm-rispondi ID_UTENTE TESTO | numeri"""
import json,os,sys,time,urllib.error,urllib.parse,urllib.request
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
def quando(t):return datetime.strptime(t,'%Y-%m-%dT%H:%M:%S%z')
def taglia(t,n):
    t=t.strip()
    if not t:raise Errore('Testo vuoto')
    if len(t)>n:raise Errore(f'Testo troppo lungo: {len(t)} su {n}')
    return t
def pubblica(url,testo,forza=False):
    testo=taglia(testo,2200)
    if testo.count('#')>30:raise Errore('Troppi hashtag')
    # non pubblica due volte: un solo reel ogni 20 ore, e mai lo stesso testo
    for m in media():
        if (m.get('caption') or '').strip()==testo:raise Errore('Testo già pubblicato: '+m['permalink'])
        if not forza and datetime.now(timezone.utc)-quando(m['timestamp'])<timedelta(hours=20):raise Errore('Oggi è già uscito: '+m['permalink'])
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
    for m in media(12):
        if not m.get('comments_count'):continue
        for c in api('GET',m['id']+'/comments',fields='id,text,username,timestamp,hidden,replies{username}').get('data',[]):
            if c.get('username')==mio or c.get('hidden') or any(r.get('username')==mio for r in c.get('replies',{}).get('data',[])):continue
            o.append({'id':c['id'],'da':c.get('username'),'testo':c.get('text'),'quando':c['timestamp'],'reel':m['permalink']})
    return o
def dm():
    """Solo chi aspetta una risposta: ultimo messaggio suo, arrivato da meno di 24 ore."""
    mio=profilo();o=[]
    for c in api('GET',profilo()+'/conversations',platform='instagram',fields='id,updated_time,messages.limit(8){id,from,message,created_time}').get('data',[]):
        L=sorted(c.get('messages',{}).get('data',[]),key=lambda x:x['created_time'])
        if not L or str(L[-1]['from']['id'])==mio:continue
        eta=datetime.now(timezone.utc)-quando(L[-1]['created_time'])
        o.append({'utente':L[-1]['from']['id'],'nome':L[-1]['from'].get('username'),'rispondibile':eta<timedelta(hours=24),'prima_volta':not any(str(x['from']['id'])==mio for x in L),'messaggi':[{'da':'io' if str(x['from']['id'])==mio else 'utente','testo':x.get('message','')} for x in L]})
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
    if c=='numeri':return numeri()
    raise Errore(__doc__)
if __name__=='__main__':
    try:print(json.dumps(main(sys.argv[1:]),ensure_ascii=False,indent=1))
    except (Errore,IndexError) as e:print('ERRORE',e,file=sys.stderr);sys.exit(1)
