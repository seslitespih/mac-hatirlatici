# App Store Connect: uygulama kaydi var mi (kontrol) / yuklenen surumu hesap sahibine deneme olarak ac (ac <surum>)
import jwt,json,os,sys,time,urllib.request,urllib.error,urllib.parse
def anahtar():
    n=int(time.time());return jwt.encode({'iss':os.environ['YAYIN'],'iat':n,'exp':n+1000,'aud':'appstoreconnect-v1'},os.environ['ASC_PRIVATE_KEY'],algorithm='ES256',headers={'kid':os.environ['ANAHTAR']})
def ist(yol,veri=None,**q):
    u='https://api.appstoreconnect.apple.com/v1/'+yol+('?'+urllib.parse.urlencode(q) if q else '')
    r=urllib.request.Request(u,json.dumps(veri).encode() if veri else None,{'Authorization':'Bearer '+anahtar(),'Content-Type':'application/json'})
    try:
        with urllib.request.urlopen(r,timeout=60) as c:
            b=c.read();return c.status,json.loads(b) if b else {}
    except urllib.error.HTTPError as e:return e.code,json.loads(e.read() or b'{}')
def hata(d):return '; '.join(e.get('code','')+' '+e.get('detail','') for e in d.get('errors',[]))
_,d=ist('apps',**{'filter[bundleId]':os.environ['KIMLIK']})
if not d.get('data'):sys.exit('UYGULAMA KAYDI YOK: once App Store Connect uzerinde acilmali '+hata(d))
app=d['data'][0]['id'];print('uygulama kaydi',app,d['data'][0]['attributes']['name'])
if sys.argv[1]=='kontrol':sys.exit()
for i in range(50):
    _,d=ist('builds',**{'filter[app]':app,'filter[version]':sys.argv[2]});b=d.get('data') or []
    durum=b[0]['attributes']['processingState'] if b else 'bekleniyor';print(i,durum,flush=True)
    if durum=='VALID':break
    if durum in('FAILED','INVALID'):sys.exit('Apple surumu kabul etmedi: '+durum)
    time.sleep(30)
else:sys.exit('Apple islemeyi bitirmedi')
_,d=ist('apps/%s/betaGroups'%app);g=[x for x in d.get('data',[]) if x['attributes'].get('isInternalGroup')]
if not g:
    k,d=ist('betaGroups',{'data':{'type':'betaGroups','attributes':{'name':'Ekip','isInternalGroup':True,'hasAccessToAllBuilds':True},'relationships':{'app':{'data':{'type':'apps','id':app}}}}})
    if k>=300:sys.exit('grup acilamadi '+hata(d))
    g=[d['data']]
gid=g[0]['id'];_,d=ist('users',**{'filter[roles]':'ACCOUNT_HOLDER'})
for x in d.get('data',[]):
    a=x['attributes'];e=a['username']
    for m in(e,a.get('firstName'),a.get('lastName')):
        if m:print('::add-mask::'+m)
    k,r=ist('betaTesters',{'data':{'type':'betaTesters','attributes':{'email':e,'firstName':a.get('firstName'),'lastName':a.get('lastName')},'relationships':{'betaGroups':{'data':[{'type':'betaGroups','id':gid}]}}}})
    if k==409:
        _,t=ist('betaTesters',**{'filter[email]':e});ids=[{'type':'betaTesters','id':y['id']} for y in t.get('data',[])]
        if ids:k,r=ist('betaGroups/%s/relationships/betaTesters'%gid,{'data':ids})
    print('deneyici eklendi' if k<300 else 'deneyici eklenemedi %s %s'%(k,hata(r)))
