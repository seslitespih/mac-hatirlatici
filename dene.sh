#!/bin/bash
# sanal iPhone'da oyunu açar, oynatır, resim çeker, kayıt ve el takibini dener
set -uo pipefail
cd "$(dirname "$0")"; mkdir -p cikti; K=com.buyucusensin.app
ID=$(xcrun simctl list devices available -j | python3 -c "
import json,sys
d=json.load(sys.stdin)['devices'];l=[(k,x) for k in sorted(d) if 'iOS' in k for x in d[k] if x['name'].startswith('iPhone')]
print(l[-1][1]['udid']);print(l[-1][0],l[-1][1]['name'],file=sys.stderr)")
xcrun simctl boot "$ID"; xcrun simctl bootstatus "$ID" -b >/dev/null
xcrun simctl install "$ID" "$(find build -name 'BuyucuSensin.app' -path '*simulator*' | head -1)"
GRUP="${1:-hepsi}"; LAN=tr
var(){ [ "$GRUP" = hepsi ] || [ "$GRUP" = "$1" ]; }
calistir(){ # ad, sayfa, kod, resim saniyeleri
  SIMCTL_CHILD_SAYFA="$2" SIMCTL_CHILD_KOD="$3" xcrun simctl launch --console-pty --terminate-running-process "$ID" $K -AppleLanguages "($LAN)" > "cikti/$1.txt" 2>&1 &
  local g=0; for s in $4; do sleep $((s-g)); g=$s; xcrun simctl io "$ID" screenshot "cikti/$1-$s.png" >/dev/null 2>&1; done
  xcrun simctl terminate "$ID" $K; echo "== $1"; grep -a BS_BILGI "cikti/$1.txt" | sed 's/.*BS_BILGI//' | cut -c1-400; }
B="const b=m=>webkit.messageHandlers.bilgi.postMessage(String(m)),bek=ms=>new Promise(r=>setTimeout(r,ms)),el_=i=>document.getElementById(i),mod=m=>document.querySelector('[data-m='+m+']').click(),hazirla=async()=>{b('acilis ekrani '+Math.round(window.ACILDI)+' ms');const t=performance.now();while(!window.HAZIR3)await bek(100);b('3B hazir '+Math.round(performance.now())+' ms, dil '+DIL)};"
# parmakla oynayan robot: en yakın işareti ekrana çizer
R="const robot=async()=>{AYR.soyle=0;for(const k in BU)save.ogr[k]=1;const c=el_('c'),ev=(a,x,y)=>c.dispatchEvent(new PointerEvent(a,{pointerId:1,clientX:x,clientY:y,bubbles:true}));c.setPointerCapture=()=>{};for(;;){await bek(650);if(!G||G.bitti||MODE!=='play')continue;let h=canli().filter(m=>m.z>-24).sort((a,b)=>b.z-a.z)[0];if(!h){const q=G.K.find(q=>q.sec<0&&!q.bit&&q.z>GORUS);if(!q)continue;h=q.g[0]}const q=ornekle(DESEN[h.des].p,34),S=innerWidth*.42,X=innerWidth/2-S/2,Y=innerHeight*.62-S/2;ev('pointerdown',X+q[0][0]*S,Y+q[0][1]*S);for(const[x,y]of q){ev('pointermove',X+x*S,Y+y*S);await bek(17)}ev('pointerup',X+q[33][0]*S,Y+q[33][1]*S)}};"
var bir && calistir 1-acilis index.html "$B void hazirla()" "2 12"
LAN=en
var bir && calistir 1b-ingilizce "index.html?bolum=9" "$B void(async()=>{await hazirla();mod('parmak');AYR.soyle=0;el_('bOyna').click()})()" "18"
LAN=tr
var bir && calistir 2-parmak "index.html?bolum=14" "$B $R void(async()=>{await hazirla();mod('parmak');AYR.soyle=0;el_('bOyna').click();await bek(2500);robot();el_('bPlay').click();for(let i=0;i<5;i++){await bek(5000);let n=0;const t=performance.now();await new Promise(r=>{const f=()=>{n++;performance.now()-t>1000?r():requestAnimationFrame(f)};f()});b(JSON.stringify({mod:MODE,cirak:G?.ek,yol:Math.round(G?.yol||0),olum:G?.olum,vurus:G?.vurus,kareSn:n}))}})()" "16 28 44"
var iki && calistir 3-kayit index.html "$B void(async()=>{await hazirla();save.sv=12;save.stars={1:3,2:2};store();await bek(500);localStorage.clear();b('web kaydi silindi')})()" "18"
var iki && calistir 4-kayit-geri index.html "$B void(async()=>{await hazirla();b('geri gelen '+localStorage.getItem('bs-kayit'))})()" "16"
var iki && calistir 5-kamera "index.html" "$B void(async()=>{await hazirla();const c=document.createElement('canvas');c.width=640;c.height=480;const g=c.getContext('2d');let i=0;setInterval(()=>{g.fillStyle='hsl('+(i++%360)+',30%,60%)';g.fillRect(0,0,640,480)},33);navigator.mediaDevices.getUserMedia=async()=>c.captureStream(30);mod('kamera');el_('bOyna').click();await bek(12000);b(JSON.stringify({mod:MODE,takip:FT.on,hata:el_('err').textContent,ms:FT.ms.toFixed(1),kare:FT.say}))})()" "28"
grep -al "HATA" cikti/*.txt && { echo "SAYFADA HATA VAR"; exit 1; }
var iki && { grep -aq 'geri gelen.*"sv":12' cikti/4-kayit-geri.txt || { echo "KAYIT GERI GELMEDI"; exit 1; }; }
var iki && { grep -aq '"takip":true' cikti/5-kamera.txt || { echo "EL TAKIBI BASLAMADI"; exit 1; }; }
exit 0
