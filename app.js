'use strict';
const $=id=>document.getElementById(id), pick=a=>a[Math.floor(Math.random()*a.length)], weekdays=['日','月','火','水','木','金','土'];
const get=(key,fallback)=>{try{return JSON.parse(localStorage.getItem('omoide-'+key))??fallback}catch{return fallback}};
const put=(key,v)=>{try{localStorage.setItem('omoide-'+key,JSON.stringify(v));return true}catch{return false}};
const DEFAULT_LOCATION=Object.freeze({name:'福岡市早良区',lat:33.5818,lon:130.3484}); // 早良区役所付近
let prefs={location:null,weather:true,speech:true,voice:'',speed:.85,med:true,masterVolume:.8,...get('prefs',{})};
if(!prefs.location)prefs.location={...DEFAULT_LOCATION};
function savePrefs(){put('prefs',prefs)}
function appVolume(){return Math.max(0,Math.min(1,Number(prefs.masterVolume)||0))}
function updateVolume(){const n=Math.round(appVolume()*100);$('volumeValue').textContent=n+'%';$('volumeDown').disabled=n===0;$('volumeUp').disabled=n===100;if(packedAudio)packedAudio.volume=appVolume()}
function changeVolume(step){prefs.masterVolume=Math.round(Math.max(0,Math.min(1,appVolume()+step))*10)/10;savePrefs();updateVolume()}
$('volumeDown').onclick=()=>changeVolume(-.1);$('volumeUp').onclick=()=>changeVolume(.1);
function dayKey(d=new Date()){return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')}
function dayNumber(d=new Date()){return Math.floor(Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())/86400000)}
function phase(d=new Date()){return d.getHours()<11?'morning':d.getHours()<17?'afternoon':'evening'}
function dateText(d){return d.getMonth()+1+'月'+d.getDate()+'日 '+weekdays[d.getDay()]+'曜日'}
function spokenDate(d){return '今日は'+dateText(d)+'です。ただいま'+d.getHours()+'時'+d.getMinutes()+'分です。'}
function showClock(){const d=new Date();$('date').textContent=d.getFullYear()+'年 '+dateText(d);$('clock').textContent=String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0');renderWeather()}
let dialogueText='',speechToken=0,typingTimer=0,startTimer=0,packedManifest=null,packedAudio=null;
const manifestAbort=new AbortController();const manifestTimer=setTimeout(()=>manifestAbort.abort(),5000);
const packedReady=fetch('./voice-manifest.json',{cache:'no-cache',signal:manifestAbort.signal}).then(r=>r.ok?r.json():null).then(v=>{if(v?.clips&&v.credit==='VOICEVOX:玄野武宏'){packedManifest=v;populateVoices()}return packedManifest}).catch(()=>null).finally(()=>clearTimeout(manifestTimer));
function voices(){return ('speechSynthesis' in window?speechSynthesis.getVoices():[]).filter(v=>v.localService===true&&/^ja(?:-|$)/i.test(v.lang))}
function populateVoices(){
 const select=$('voice'),list=voices();select.replaceChildren();
 if(packedManifest){select.add(new Option('玄野武宏（収録済み・オフライン）','packed'));select.disabled=true;$('voiceHelp').textContent='収録音声を使用します。スマホの読み上げ設定は不要です。';return}select.disabled=false;
 if(!list.length){select.add(new Option('端末内の日本語音声が見つかりません',''));$('voiceHelp').textContent='スマホの設定で日本語の読み上げ音声をダウンロードしてください。音声がなくても文字で楽しめます。';return}
 list.forEach(v=>select.add(new Option(v.name,v.voiceURI)));select.value=list.some(v=>v.voiceURI===prefs.voice)?prefs.voice:list[0].voiceURI;$('voiceHelp').textContent='通信しない日本語音声だけを使用します。';
}
// Reveal the current dialogue from left to right, following speech boundaries where available.
function paintDialogue(text,full=true){
 dialogueText=text;
 $('speechReserve').textContent=text;
 $('speech').textContent=full?text:'';
 $('speech').setAttribute('aria-label',text);
}
function clearSpeechTimers(){clearInterval(typingTimer);clearTimeout(startTimer);typingTimer=startTimer=0}
function stopSpeech(){
 speechToken++;clearSpeechTimers();
 if(packedAudio){packedAudio.onended=packedAudio.onerror=null;packedAudio.pause();packedAudio.removeAttribute('src');packedAudio.load()}
 if(dialogueText)$('speech').textContent=dialogueText;
 if('speechSynthesis' in window)speechSynthesis.cancel();
}
// Keep the exact kanji on screen, but tell the voice engine the intended reading.
function pronunciation(text){
 const name='惠子さん',reading='けいこさん',map=[0];let spoken='',i=0;
 while(i<text.length){
  if(text.startsWith(name,i)){
   spoken+=reading;
   for(let j=1;j<=reading.length;j++)map.push(i+Math.floor(j*name.length/reading.length));
   i+=name.length;
  }else{spoken+=text[i];map.push(++i)}
 }
 return {text:spoken,map};
}
function playPacked(text,plan,{token,dialogue,onDone}){
 if(!packedAudio)packedAudio=new Audio();
 const a=packedAudio;let index=0,done=false;
 const finish=(failed=false)=>{
  if(done||token!==speechToken)return;done=true;clearSpeechTimers();a.onended=a.onerror=null;
  if(dialogue)$('speech').textContent=text;
  if(failed){a.pause();$('voiceStatus').hidden=false;$('voiceStatus').textContent='音声を聞くには「もう一度聞く」を押してください。'}
  if(onDone)startTimer=setTimeout(()=>{if(token===speechToken)onDone()},failed?Math.max(2500,Math.min(6500,text.length*100)):350);
 };
 if(dialogue)paintDialogue(text,false);
 function next(){
  if(done||token!==speechToken)return;clearSpeechTimers();
  if(index>=plan.length){finish();return}
  const clip=plan[index++];a.src=new URL(packedManifest.clips[clip.key],document.baseURI).href;a.volume=appVolume();a.playbackRate=Math.max(.65,Math.min(1.3,prefs.speed/.85));
  a.onended=()=>{if(dialogue)$('speech').textContent=text.slice(0,clip.end);next()};
  a.onerror=()=>finish(true);
  const playing=a.play();
  startTimer=setTimeout(()=>{if(token===speechToken)finish(true)},6000);
  Promise.resolve(playing).then(()=>{
   if(done||token!==speechToken)return;clearTimeout(startTimer);$('voiceStatus').hidden=true;
   if(dialogue){$('speech').textContent=text.slice(0,clip.start+1);typingTimer=setInterval(()=>{
    if(done||token!==speechToken)return;
    const frac=Number.isFinite(a.duration)&&a.duration>0?Math.min(1,a.currentTime/a.duration):0;
    $('speech').textContent=text.slice(0,Math.min(clip.end,clip.start+Math.max(1,Math.floor((clip.end-clip.start)*frac))));
   },45)}
  }).catch(()=>finish(true));
 }
 next();
}
function speak(text,{force=false,dialogue=false,onDone=null}={}){
 stopSpeech();const token=speechToken;
 if(dialogue)paintDialogue(text);
 const finishSilently=()=>{if(onDone)startTimer=setTimeout(()=>{if(token===speechToken)onDone()},Math.max(2500,Math.min(6500,text.length*100)))};
 if((!prefs.speech&&!force)||appVolume()===0){finishSilently();return;}
 const plan=voicePlan(text);
 if(packedManifest&&plan.length&&plan.every(v=>packedManifest.clips[v.key])){playPacked(text,plan,{token,dialogue,onDone});return}
 if(!('speechSynthesis' in window)){$('voiceStatus').hidden=false;$('voiceStatus').textContent='この端末は音声読み上げに対応していません。';finishSilently();return}
 const list=voices(),voice=list.find(v=>v.voiceURI===prefs.voice)||list[0];
 if(!voice){$('voiceStatus').hidden=false;$('voiceStatus').textContent='端末の日本語音声を設定すると、通信なしで読み上げできます。';finishSilently();return}
 if(dialogue)paintDialogue(text,false);
 const voiced=pronunciation(text);
 const msg=new SpeechSynthesisUtterance(voiced.text);msg.voice=voice;msg.lang='ja-JP';msg.rate=prefs.speed;msg.volume=appVolume();
 let started=false,shown=0,lastBoundary=0,lastTick=0,finished=false;
 function reveal(count){if(!dialogue||token!==speechToken)return;shown=Math.min(text.length,Math.max(shown,count));$('speech').textContent=text.slice(0,shown)}
 function finish({silent=false}={}){if(token!==speechToken||finished)return;finished=true;clearSpeechTimers();if(dialogue)$('speech').textContent=text;if(onDone){if(silent)finishSilently();else startTimer=setTimeout(()=>{if(token===speechToken)onDone()},350)}}
 function fail(){if(token!==speechToken||finished)return;finish({silent:true});$('voiceStatus').hidden=false;$('voiceStatus').textContent='音声を聞くには「もう一度聞く」を押してください。'}
 msg.onstart=()=>{
  if(token!==speechToken||finished)return;
  started=true;clearTimeout(startTimer);$('voiceStatus').hidden=true;
  if(!dialogue)return;
  paintDialogue(text,false);reveal(1);lastTick=performance.now();
  // Some Android voices do not send word-boundary events. In that case use a gentle estimated pace.
  const step=Math.round(1000/(5.5*prefs.speed));
  typingTimer=setInterval(()=>{
   if(token!==speechToken||finished)return;
   const now=performance.now();
   if(!lastBoundary||now-lastBoundary>900){const n=Math.floor((now-lastTick)/step);if(n>0){reveal(shown+n);lastTick+=n*step}}
   else lastTick=now;
  },45);
 };
 msg.onboundary=e=>{if(!started||finished||token!==speechToken||!dialogue)return;lastBoundary=performance.now();lastTick=lastBoundary;reveal(voiced.map[Math.min(voiced.text.length,Math.max(0,e.charIndex+Math.max(1,e.charLength||1)))])};
 msg.onend=()=>finish();
 msg.onerror=e=>{if(e.error==='canceled'||e.error==='interrupted'){finish({silent:true});return}fail()};
 startTimer=setTimeout(()=>{if(!started&&token===speechToken){fail();speechSynthesis.cancel()}},3000);
 try{speechSynthesis.speak(msg)}catch{fail()}
}
function say(text,onDone=null){speak(text,{dialogue:true,onDone})}
function feedback(text){speak(text)}
if('speechSynthesis' in window){speechSynthesis.addEventListener('voiceschanged',populateVoices);populateVoices()}
$('speak').onclick=()=>{++talkToken;speak(dialogueText||$('speech').textContent,{force:true,dialogue:true,onDone:talkFinished?advanceToGames:null})};
function weatherKey(){return prefs.location?dayKey()+'|'+prefs.location.lat+','+prefs.location.lon:''}
let weatherData=get('weatherData',null),weatherPending=null;
function weatherToday(){return prefs.weather&&weatherData?.key===weatherKey()?weatherData:null}
function descWeather(code){if(code===0)return '晴れ';if(code<=2)return '晴れ時々くもり';if(code===3)return 'くもり';if(code<=48)return '霧';if(code>=71&&code<=77||code===85||code===86)return '雪';if(code>=95)return '雷雨';return '雨'}
function weatherSentence(){const w=weatherToday();if(!w)return '';let text='今日の天気予報は'+w.desc+'です。';if(w.morningRain)text+='午前中は雨が降る可能性があります。お出かけの時は傘があると安心ですね。';else if(w.desc.includes('雨')||w.prob>=50)text+='お出かけの時は傘があると安心ですね。';else if(w.desc.includes('雪'))text+='足元に気をつけてくださいね。';return text}
function renderWeather(){const w=weatherToday();$('weather').textContent=!prefs.weather?'天気：通信なし':!prefs.location?'天気：設定で地域を選んでね':w?prefs.location.name+'：'+w.desc+(Number.isFinite(w.prob)?'・降水確率 '+w.prob+'%':'')+'（今日の予報）':prefs.location.name+'：天気予報は未取得'}
async function fetchWeather(){
 const key=weatherKey();if(!prefs.weather||!key||weatherToday()||!navigator.onLine||get('weatherAttempt','')===key)return;
 if(weatherPending)return weatherPending;
 if(!put('weatherAttempt',key))return; // do not repeat requests when storage is unavailable
 const location={...prefs.location};
 weatherPending=(async()=>{try{
 const url=new URL('https://api.open-meteo.com/v1/forecast');url.search=new URLSearchParams({latitude:location.lat,longitude:location.lon,timezone:'Asia/Tokyo',forecast_days:'1',daily:'weather_code,precipitation_probability_max',hourly:'precipitation_probability'}).toString();
 const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),5000);let data;
 try{const response=await fetch(url,{signal:ctrl.signal,cache:'no-store'});if(!response.ok)throw Error('天気の取得に失敗');data=await response.json()}finally{clearTimeout(timer)}
 if(data.daily?.time?.[0]!==dayKey()||!Number.isFinite(data.daily?.weather_code?.[0]))throw Error('予報なし');
 const morning=(data.hourly?.time||[]).map((t,i)=>({t,p:data.hourly.precipitation_probability[i]})).some(v=>Number(v.t.slice(11,13))>=6&&Number(v.t.slice(11,13))<12&&v.p>=60);
 weatherData={key,desc:descWeather(data.daily.weather_code[0]),prob:data.daily.precipitation_probability_max[0],morningRain:morning};put('weatherData',weatherData);
 }catch{}finally{weatherPending=null;renderWeather()}})();return weatherPending
}
async function selectDefaultLocation(){
 prefs.location={...DEFAULT_LOCATION};savePrefs();$('city').value=DEFAULT_LOCATION.name;$('cityResults').replaceChildren();$('cityStatus').textContent='設定済み：'+DEFAULT_LOCATION.name;renderWeather();if(weatherPending)await weatherPending;await fetchWeather();renderWeather();
}
$('defaultCity').onclick=selectDefaultLocation;
$('findCity').onclick=async()=>{
 const q=$('city').value.trim();if(!q)return;
 if(/^(?:福岡県)?(?:福岡市)?早良区$|^Sawara(?:[ -]ku)?$/i.test(q.replace(/\s+/g,''))){await selectDefaultLocation();return}
 $('cityStatus').textContent='検索中…';$('cityResults').replaceChildren();$('findCity').disabled=true;
 try{const url=new URL('https://geocoding-api.open-meteo.com/v1/search');url.search=new URLSearchParams({name:q,count:'10',language:'ja',format:'json',countryCode:'JP'}).toString();
 const response=await fetch(url,{signal:AbortSignal.timeout(7000)});if(!response.ok)throw Error();const data=await response.json();let results=(data.results||[]).filter(r=>r.country_code==='JP'&&Number.isFinite(r.latitude)&&Number.isFinite(r.longitude));
 if(!results.length){$('cityStatus').textContent='見つからなかったよ。「市」を外すか、ローマ字でも試してね。';return}
 $('cityStatus').textContent='地域を選んでください。';
 results.forEach(r=>{let b=document.createElement('button');b.className='outline';b.textContent=[r.name,r.admin1,r.admin2].filter(Boolean).join('・');b.onclick=async()=>{
 prefs.location={name:r.name,lat:r.latitude,lon:r.longitude};savePrefs();$('cityResults').replaceChildren();$('cityStatus').textContent='設定済み：'+r.name;await fetchWeather();renderWeather();
 };$('cityResults').append(b)});
 }catch{$('cityStatus').textContent='検索できませんでした。通信できる時に試してください。'}finally{$('findCity').disabled=false}
};
let visit=get('visit',{day:'',n:0}),talkToken=0,talkStep=0,talkFinished=false,talkQuestions=[];
const GAME_PROMPT='惠子さん、それでは今日は何をして遊びますか？';
function nextVisit(){const key=dayKey();visit={day:key,n:visit.day===key?visit.n+1:1};put('visit',visit);return visit.n-1}
function makeQuestions(index,d){
 const seed=dayNumber(d)+index,p=phase(d),meal=p==='morning'?'朝ごはん':p==='afternoon'?'お昼ごはん':'晩ごはん';
 const mealQ={kind:'meal',text:'ところで、'+meal+'は食べましたか？',options:[['yes','はい'],['no','いいえ']]};
 const medQ={kind:'med',text:'ところで、お薬はもう飲みましたか？',options:[['yes','はい'],['no','いいえ']]};
 const topics=TIME_TOPICS[p].filter(q=>prefs.med||!q.medical);
 // Always three turns; choose two time-appropriate topics, plus a meal or general conversation.
 const shuffled=shuffle(topics),chosen=shuffled.slice(0,2);
 const mealAlready=chosen.some(q=>q.kind==='meal');
 const fallback=mealAlready?pick(FRIENDLY_TOPICS):mealQ;
 return shuffle([...chosen,fallback]);

}
function nextReply(kind,key){
 const pool=RESPONSES[kind][key],storageKey='last-reply-'+kind+'-'+key,last=get(storageKey,-1);
 const available=pool.map((_,i)=>i).filter(i=>i!==last);
 const index=pick(available);put(storageKey,index);return pool[index];
}
function showAnswers(){
 const box=$('answers'),q=talkQuestions[talkStep];box.replaceChildren();
 $('talkProgress').textContent='おしゃべり '+(talkStep+1)+' / '+talkQuestions.length;
 for(const [key,label] of q.options){const b=document.createElement('button');b.textContent=label;b.className=key==='yes'||key==='good'?'green':key==='no'||key==='tired'?'orange':'blue';b.onclick=()=>answer(q,key);box.append(b)}
}
function answer(q,key){
 if(current!=='home'||talkFinished||talkQuestions[talkStep]!==q)return;
 ++talkToken;
 const baseReply=(q.kind==='meal'||q.kind==='med')?nextReply(q.kind,key):pick(q.replies[key]);
 const reply=(talkStep===1?'惠子さん、':'')+baseReply;
 talkStep++;
 if(talkStep<talkQuestions.length){
  showAnswers();say(reply+'\n'+talkQuestions[talkStep].text);
 }else{
  talkFinished=true;$('answers').replaceChildren();$('talkProgress').textContent='おしゃべり完了';$('finishTalk').hidden=false;
  say(reply+' お話ししてくれてありがとう。',advanceToGames);
 }
}
function advanceToGames(){if(current==='home'&&talkFinished)go('games')}
async function greet({fresh=false}={}){
 const token=++talkToken,idx=fresh?nextVisit():Math.max(0,visit.n-1),d=new Date(),g=GREETINGS[phase(d)][((dayNumber(d)%30)+30)%30];
 talkQuestions=makeQuestions(idx,d);talkStep=0;talkFinished=false;$('finishTalk').hidden=true;
 const opening=g.match(/^.*?[。！？]/)?.[0]||g;
 const daily=g.slice(opening.length);
 const make=()=>[opening,INTRO,daily?'惠子さん、'+daily:'',spokenDate(d),weatherSentence(),talkQuestions[0].text].filter(Boolean).join('\n');
 stopSpeech();paintDialogue(make(),!(prefs.speech&&(packedManifest||voices().length)&&appVolume()>0));showAnswers();
 await Promise.all([fetchWeather(),packedReady]);
 if(token!==talkToken||current!=='home')return;
 say(make());
}
$('finishTalk').onclick=advanceToGames;
let current='home',prefsReturn='home';
function go(id,{historyEntry=true}={}){
 const element=document.getElementById(id);if(!element?.classList.contains('screen'))return;
 const previous=current;
 if(id!==previous){++talkToken;stopSpeech()}
 if(id==='prefs'&&previous!=='prefs')prefsReturn=previous;
 current=id;document.querySelectorAll('.screen').forEach(s=>s.hidden=s.id!==id);$('footer').hidden=id==='home'||id==='games'||id==='closed';window.scrollTo(0,0);
 $('backHome').textContent=id==='prefs'?'戻る':'遊びを選ぶ画面に戻る';
 if(historyEntry&&history.state?.screen!==id)history.pushState({screen:id},'');
 if(id==='games'&&previous!==id)feedback(GAME_PROMPT);
 if(id==='brain'&&!$('brainPanel').children.length)makeCalc();
 if(id==='quiz'&&!quizCurrent)showQuiz();
 if(id==='idioms'&&!idiomCurrent)showIdiom();
 if(id==='cross'&&!puzzle)loadPuzzle();
 if(id==='photos')renderPhotos();
 if(id==='prefs'){populateVoices();$('city').value=prefs.location?.name||'';$('cityStatus').textContent=prefs.location?'設定済み：'+prefs.location.name:'地域が未設定です'}
}
history.replaceState({screen:'home'},'');window.addEventListener('popstate',e=>go(e.state?.screen||'home',{historyEntry:false}));
$('settings').onclick=()=>go('prefs');$('backHome').onclick=()=>go(current==='prefs'?prefsReturn:'games');
$('restartTalk').onclick=()=>{go('home');greet({fresh:true})};
$('closeApp').onclick=()=>{go('closed');$('breakNotice').hidden=true;stopSpeech();try{window.close()}catch{}};
$('reopen').onclick=()=>{go('home');greet({fresh:true})};
$('repeatGames').onclick=()=>speak(GAME_PROMPT,{force:true});
document.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>go(b.dataset.go));
$('weatherEnabled').checked=prefs.weather;$('weatherEnabled').onchange=()=>{prefs.weather=$('weatherEnabled').checked;savePrefs();renderWeather();if(prefs.weather)fetchWeather()};
$('speechEnabled').checked=prefs.speech;$('speechEnabled').onchange=()=>{prefs.speech=$('speechEnabled').checked;savePrefs();if(!prefs.speech)stopSpeech()};
$('voice').onchange=()=>{prefs.voice=$('voice').value;savePrefs()};$('speed').value=prefs.speed;$('speed').oninput=()=>{prefs.speed=Number($('speed').value);savePrefs()};
$('medEnabled').checked=prefs.med;$('medEnabled').onchange=()=>{prefs.med=$('medEnabled').checked;savePrefs()};
$('testVoice').onclick=()=>speak('惠子さん、こんにちは。今日もゆっくり楽しみましょうね。',{force:true});
let quizCurrent=null,quizTotal=0,quizCorrect=0,quizDeck=[],quizDifficulty='easy';
let idiomCurrent=null,idiomTotal=0,idiomCorrect=0,idiomDeck=[],idiomDifficulty='easy';
function shuffle(a){let r=[...a];for(let i=r.length-1;i>0;i--){let j=Math.floor(Math.random()*(i+1));[r[i],r[j]]=[r[j],r[i]]}return r}
const CORRECT_REPLIES=['正解！すばらしい！','大正解！お見事です。','よくわかりましたね！'];
const WRONG_REPLIES=['残念！','惜しい！'];
function scrollFeedback(result,next){
 requestAnimationFrame(()=>{const top=result.getBoundingClientRect().top,bottom=next.getBoundingClientRect().bottom,header=document.querySelector('.topbar').getBoundingClientRect().bottom,footer=$('footer').getBoundingClientRect().top;
 if(top<header||bottom>footer-8){const y=window.scrollY+bottom-footer+12;window.scrollTo({top:Math.max(0,Math.min(y,window.scrollY+top-header-8)),behavior:'smooth'})}})
}
function renderQuestion(q,{question,options,result,next,score,answers,record}){
 $(question).textContent=q[0];$(result).textContent='';$(next).hidden=true;const box=$(options);box.replaceChildren();
 const order=shuffle(q[1].map((opt,i)=>({opt,i})));
 for(const {opt,i} of order){const b=document.createElement('button');b.className='outline';b.textContent=opt;b.onclick=()=>{
  box.querySelectorAll('button').forEach(x=>x.disabled=true);const correct=i===q[2];if(correct)b.className='green';else b.className='orange';
  record(correct);const reply=correct?pick(CORRECT_REPLIES):pick(WRONG_REPLIES)+' 正解は「'+q[1][q[2]]+'」でした！';
  $(result).textContent=reply;$(next).hidden=false;feedback(reply);scrollFeedback($(result),$(next));
 };box.append(b)}
}
function showQuiz(){if(!quizDeck.length)quizDeck=shuffle(QUIZZES[quizDifficulty]);quizCurrent=quizDeck.pop();$('quizScore').textContent=quizTotal+'問中 '+quizCorrect+'問正解';renderQuestion(quizCurrent,{question:'quizQuestion',options:'quizOptions',result:'quizResult',next:'nextQuiz',record:ok=>{quizTotal++;if(ok)quizCorrect++;$('quizScore').textContent=quizTotal+'問中 '+quizCorrect+'問正解'}})}
function showIdiom(){if(!idiomDeck.length)idiomDeck=shuffle(IDIOMS[idiomDifficulty]);idiomCurrent=idiomDeck.pop();$('idiomScore').textContent=idiomTotal+'問中 '+idiomCorrect+'問正解';renderQuestion(idiomCurrent,{question:'idiomQuestion',options:'idiomOptions',result:'idiomResult',next:'nextIdiom',record:ok=>{idiomTotal++;if(ok)idiomCorrect++;$('idiomScore').textContent=idiomTotal+'問中 '+idiomCorrect+'問正解'}})}
document.querySelectorAll('input[name="quizDifficulty"]').forEach(r=>r.onchange=()=>{if(r.checked){quizDifficulty=r.value;quizDeck=[];quizTotal=quizCorrect=0;showQuiz()}});
document.querySelectorAll('input[name="idiomDifficulty"]').forEach(r=>r.onchange=()=>{if(r.checked){idiomDifficulty=r.value;idiomDeck=[];idiomTotal=idiomCorrect=0;showIdiom()}});
$('nextQuiz').onclick=()=>{showQuiz();$('quizQuestion').scrollIntoView({block:'nearest',behavior:'smooth'})};
$('nextIdiom').onclick=()=>{showIdiom();$('idiomQuestion').scrollIntoView({block:'nearest',behavior:'smooth'})};
function button(text,cls,fn){let b=document.createElement('button');b.textContent=text;b.className=cls;b.onclick=fn;return b}
let brainRound=0;
function renderBrain(question,answer,choices,next){const box=$('brainPanel');box.replaceChildren();const h=document.createElement('div');h.className='number';h.textContent=question;box.append(h);const opts=document.createElement('div');opts.className='choices';const status=document.createElement('p');status.className='feedback';status.setAttribute('aria-live','polite');const nextButton=button('次の問題','blue wide',next);nextButton.hidden=true;for(const v of shuffle(choices)){opts.append(button(v,'outline',()=>{opts.querySelectorAll('button').forEach(b=>b.disabled=true);const ok=String(v)===String(answer);status.textContent=ok?'正解！すばらしいです。':'大丈夫。答えは '+answer+' です。';feedback(status.textContent);nextButton.hidden=false}))}box.append(opts,status,nextButton)}
function makeCalc(){++brainRound;const a=1+Math.floor(Math.random()*40),b=1+Math.floor(Math.random()*20),minus=Math.random()<.5&&a>=b,answer=minus?a-b:a+b,opts=new Set([answer]);while(opts.size<4)opts.add(Math.max(0,answer+Math.floor(Math.random()*13)-6));renderBrain(a+(minus?' − ':' ＋ ')+b+' ＝ ?',answer,[...opts],makeCalc)}
function makeMemory(){const round=++brainRound;const digits=String(100+Math.floor(Math.random()*900));const box=$('brainPanel');box.replaceChildren();let p=document.createElement('p');p.textContent='この数字をゆっくり覚えてくださいね。';let num=document.createElement('div');num.className='number';num.textContent=digits;box.append(p,num,button('覚えた！','blue wide',()=>{if(round!==brainRound)return;const opts=new Set([digits,digits[2]+digits[1]+digits[0]]);while(opts.size<4)opts.add(String(100+Math.floor(Math.random()*900)));renderBrain('さっきの数字は？',digits,[...opts],makeMemory)}))}
$('calcMode').onclick=makeCalc;$('memoryMode').onclick=makeMemory;
let puzzle=null,puzzleIndex=-1,entries={},selected=null,given=new Set(),clueStart=null,crossDifficulty='easy';
const KANA='あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをんがぎぐげござじずぜぞだぢづでどばびぶべぼぱぴぷぺぽゃゅょっ'.split('');
function loadPuzzle({advance=true}={}){if(advance||puzzleIndex<0)puzzleIndex=(puzzleIndex+1)%PUZZLES.length;puzzle=PUZZLES[puzzleIndex];entries={};given=new Set();selected=null;clueStart=null;const ids=shuffle(puzzle.letters.map((_,i)=>i+1));for(const id of ids.slice(0,Math.min(ids.length-1,({easy:5,normal:3,hard:1})[crossDifficulty]))){given.add(id);entries[id]=puzzle.letters[id-1]}$('crossStatus').textContent='まずは空いているマスを選んでね。';drawPuzzle();$('clues').textContent='';for(const c of puzzle.clues){const number=puzzle.rows[c.y-1][c.x-1],b=button(number+'番 '+(c.direction==='横'?'→':'↓')+'：'+c.hint,'clue-button',()=>{selected=number;clueStart=[c.y-1,c.x-1];drawPuzzle();$('crossStatus').textContent=number+'番から始めよう。';});$('clues').append(b)}}
function drawPuzzle(){const box=$('board');box.style.gridTemplateColumns='repeat('+puzzle.rows[0].length+',minmax(0,1fr))';box.replaceChildren();for(const [ri,row] of puzzle.rows.entries())for(const [ci,id] of row.entries()){if(!id){const b=document.createElement('div');b.className='black';box.append(b);continue}const b=button('', 'cell'+(given.has(id)?' given':'')+(selected===id?' selected':'')+(clueStart?.[0]===ri&&clueStart?.[1]===ci?' clue-start':''),()=>{selected=id;clueStart=null;drawPuzzle();$('crossStatus').textContent=id+'番の文字を選んでね。'});const n=document.createElement('small');n.textContent=id;b.append(n,document.createTextNode(entries[id]||''));b.setAttribute('aria-label',id+'番 '+(entries[id]||'空欄'));box.append(b)}}
function enterKana(ch){if(!selected){$('crossStatus').textContent='先にマスを選んでね。';return}if(given.has(selected)){$('crossStatus').textContent='ここはヒントの文字だよ。';return}entries[selected]=ch;drawPuzzle();if(puzzle.letters.every((l,i)=>entries[i+1]===l)){$('crossStatus').textContent='完成！おめでとうございます！';feedback('完成！おめでとうございます！')}else $('crossStatus').textContent=Object.values(entries).filter(Boolean).length===puzzle.letters.length?'もう一度、言葉を確認してみましょう。':'その調子です。'}
for(const ch of KANA)$('kana').append(button(ch,'',()=>enterKana(ch)));
document.querySelectorAll('input[name="crossDifficulty"]').forEach(r=>r.onchange=()=>{if(r.checked){crossDifficulty=r.value;loadPuzzle({advance:false})}});
$('eraseKana').onclick=()=>enterKana('');$('nextPuzzle').onclick=()=>loadPuzzle();$('hint').onclick=()=>{if(!puzzle)return;const id=selected&&!given.has(selected)?selected:puzzle.letters.findIndex((l,i)=>entries[i+1]!==l)+1;if(!id)return;selected=id;entries[id]=puzzle.letters[id-1];given.add(id);drawPuzzle();$('crossStatus').textContent=puzzle.letters.every((l,i)=>entries[i+1]===l)?'完成！おめでとう！':id+'番の文字を入れました。'};
let dbPromise=null,photos=[],photoIndex=0,photoURL=null,thumbnailURLs=[];
function database(){if(!dbPromise)dbPromise=new Promise((resolve,reject)=>{let req=indexedDB.open('omoide-photos',1);req.onupgradeneeded=()=>req.result.createObjectStore('images',{keyPath:'id',autoIncrement:true});req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)});return dbPromise}
async function photoRequest(mode,operation){const db=await database();return new Promise((resolve,reject)=>{const tx=db.transaction('images',mode),request=operation(tx.objectStore('images'));tx.oncomplete=()=>resolve(request.result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error)})}
async function renderPhotos(){try{photos=await photoRequest('readonly',s=>s.getAll());photoIndex=Math.max(0,Math.min(photoIndex,photos.length-1));$('photoEmpty').hidden=!!photos.length;$('photoView').hidden=!photos.length;$('removePhoto').hidden=!photos.length;$('sharePhoto').hidden=!photos.length;if(photoURL)URL.revokeObjectURL(photoURL);photoURL=null;if(photos.length){photoURL=URL.createObjectURL(photos[photoIndex].blob);$('photoImage').src=photoURL;$('photoCount').textContent=(photoIndex+1)+' / '+photos.length+'枚'}else $('photoImage').removeAttribute('src');renderAlbumGrid()}catch{$('photoEmpty').hidden=false;$('photoEmpty').textContent='写真を読み込めませんでした。'}}
async function resizePhoto(file){const bitmap=await createImageBitmap(file);const scale=Math.min(1,1500/Math.max(bitmap.width,bitmap.height));const canvas=document.createElement('canvas');canvas.width=Math.round(bitmap.width*scale);canvas.height=Math.round(bitmap.height*scale);canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();return await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error()),'image/jpeg',.86))}
$('photoInput').onchange=async()=>{const files=[...$('photoInput').files];$('photoInput').value='';for(const file of files){try{const blob=await resizePhoto(file);await photoRequest('readwrite',s=>s.add({blob}))}catch{alert('一部の写真を保存できませんでした。')}}await renderPhotos()};
$('prevPhoto').onclick=()=>{if(photos.length){photoIndex=(photoIndex+photos.length-1)%photos.length;renderPhotos()}};$('nextPhoto').onclick=()=>{if(photos.length){photoIndex=(photoIndex+1)%photos.length;renderPhotos()}};$('removePhoto').onclick=async()=>{if(photos.length&&confirm('このアプリから写真を削除しますか？元の写真は消えません。')){await photoRequest('readwrite',s=>s.delete(photos[photoIndex].id));renderPhotos()}};
function renderAlbumGrid(){
 thumbnailURLs.forEach(u=>URL.revokeObjectURL(u));thumbnailURLs=[];const grid=$('albumGrid');grid.replaceChildren();
 photos.forEach((p,i)=>{const url=URL.createObjectURL(p.blob);thumbnailURLs.push(url);const b=button('','album-tile'+(i===photoIndex?' selected':''),()=>{photoIndex=i;renderPhotos()});const img=document.createElement('img');img.src=url;img.alt=(i+1)+'枚目';img.loading='lazy';b.append(img);grid.append(b)})
}
$('sharePhoto').onclick=async()=>{if(!photos.length)return;const blob=photos[photoIndex].blob;const file=new File([blob],'omoide.jpg',{type:blob.type||'image/jpeg'});try{if(navigator.canShare?.({files:[file]})){await navigator.share({files:[file]});$('albumStatus').textContent='共有メニューを開きました。'}else $('albumStatus').textContent='この機種ではアプリからの共有に対応していません。写真アプリの共有機能を使ってください。'}catch(e){if(e.name!=='AbortError')$('albumStatus').textContent='共有できませんでした。'}};
let activeMillis=0,activeTick=Date.now(),breakPending=false;
function tickBreak(){
 const now=Date.now(),elapsed=Math.min(now-activeTick,30000);activeTick=now;
 if(document.hidden||current==='closed')return;
 activeMillis+=Math.max(0,elapsed);
 if(activeMillis>=30*60*1000){activeMillis-=30*60*1000;breakPending=true}
 if(breakPending){
  $('breakNotice').hidden=false;
  if(!(packedAudio&&!packedAudio.paused)&&!('speechSynthesis'in window&&speechSynthesis.speaking)){breakPending=false;speak(BREAK_PROMPT)}
 }
}
$('dismissBreak').onclick=()=>{$('breakNotice').hidden=true;breakPending=false};
setInterval(tickBreak,5000);
let hiddenAt=0;document.addEventListener('visibilitychange',()=>{activeTick=Date.now();if(document.hidden){hiddenAt=Date.now();++talkToken;stopSpeech()}else if((current==='home'||current==='games'||current==='closed')&&Date.now()-hiddenAt>5000){if(current!=='home')go('home');showClock();greet({fresh:true})}});
updateVolume();showClock();setInterval(showClock,15000);
const albumParam=new URL(location.href).searchParams.get('album');
if(albumParam){history.replaceState({screen:'home'},'',location.pathname);go('photos');$('albumStatus').textContent=albumParam==='shared'?'共有した写真を追加しました。':albumParam==='empty'?'共有した写真を受信できませんでした。写真を保存して追加してください。':''}
else greet({fresh:true});
if('serviceWorker'in navigator&&location.protocol==='https:'){
 $('offlineStatus').textContent='音声をオフライン用に準備中です（初回のみ）。';
 const ping=()=>navigator.serviceWorker.controller?.postMessage({type:'VOICE_CACHE_STATUS'});
 navigator.serviceWorker.addEventListener('message',e=>{if(e.data?.type==='VOICE_OFFLINE_READY')$('offlineStatus').textContent='音声のオフライン保存が完了しました。天気だけ通信します。'});
 navigator.serviceWorker.addEventListener('controllerchange',ping);
 navigator.serviceWorker.register('./sw.js').then(()=>navigator.serviceWorker.ready).then(ping).catch(()=>{$('offlineStatus').textContent='まだオフライン準備ができていません。'});
}else $('offlineStatus').textContent='HTTPSで公開するとオフライン利用ができます。';
