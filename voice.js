// Generic optional honorific readings, shared by every installation.
const NAME_READINGS=['あいこ','あきこ','あつこ','いつこ','えいこ','えつこ','かずこ','かつこ','きょうこ','くみこ','けいこ','さちこ','さとこ','たえこ','たかこ','ちえこ','てるこ','としこ','なおこ','のぶこ','はなこ','ひろこ','ふみこ','まさこ','みちこ','みつこ','やすこ','ゆうこ','よしこ','れいこ'];
const NAME_SUFFIXES=['','、','。','！','？','は','の','に','が','を','と','なら'];
function nameAudioKey(reading,suffix=''){return reading+'さま'+suffix}
function splitNamedPlan(text){
 const out=[];
 let from=0;
 for(const m of text.matchAll(/お客様(?:なら|[、。！？はのにがをと])?/g)){
  if(m.index>from)for(const v of voicePlan(text.slice(from,m.index),{joinName:true}))out.push({...v,start:v.start+from,end:v.end+from});
  const suffix=m[0].slice('お客様'.length);out.push({key:m[0],start:m.index,end:m.index+m[0].length,nameSuffix:suffix});
  from=m.index+m[0].length;
 }
 if(from<text.length)for(const v of voicePlan(text.slice(from),{joinName:true}))out.push({...v,start:v.start+from,end:v.end+from});
 return out;
}
// Shared between the web app and the offline audio generator.
// Each entry includes its position in the text, so captions can follow the audio.
function voicePlan(text,{joinName=false}={}){
 const result=[];
 function add(key,start,end){if(key)result.push({key,start,end})}
 function parse(part,start){
  const name='お客様、';
  if(!joinName&&part.startsWith(name)){add(name,start,start+name.length);parse(part.slice(name.length),start+name.length);return}
  // Assemble dynamic date/time without requiring audio for every possible date.
  let m=part.match(/^本日は(\d+)月(\d+)日(で)?([日月火水木金土])曜日です。$/);
  if(m){const chunks=['本日は',m[1]+'月',m[2]+'日',m[3]||'',m[4]+'曜日です。'];let at=start;for(const k of chunks){add(k,at,at+k.length);at+=k.length}return}
  m=part.match(/^本日は(\d+)月(\d+)日([日月火水木金土])曜日で、只今のお時間は、(\d+)時(\d+)分でございます。$/);
  if(m){const chunks=['本日は',m[1]+'月',m[2]+'日',m[3]+'曜日で、','只今のお時間は、',m[4]+'時',m[5]+'分でございます。'];let at=start;for(const k of chunks){add(k,at,at+k.length);at+=k.length}return}
  m=part.match(/^ただ今の時間は(\d+)時(\d+)分です。$/);
  if(m){const chunks=['ただ今の時間は',m[1]+'時',m[2]+'分です。'];let at=start;for(const k of chunks){add(k,at,at+k.length);at+=k.length}return}
  const date=part.match(/^今日は(\d+)月(\d+)日\s*([日月火水木金土])曜日です。$/);
  const time=part.match(/^ただいま(\d+)時(\d+)分です。$/);
  const num=part.match(/^答えは\s*(\d+)\s*です。$/);
  if(date){const m=date[1]+'月',d=date[2]+'日',w=date[3]+'曜日です。';add('今日は',start,start+3);add(m,start+3,start+3+m.length);add(d,start+3+m.length,start+3+m.length+d.length);add(w,start+part.indexOf(w),start+part.length);return}
  if(time){const h=time[1]+'時',m=time[2]+'分です。';add('ただいま',start,start+4);add(h,start+4,start+4+h.length);add(m,start+4+h.length,start+part.length);return}
  if(num){const digits=num[1],offset=part.indexOf(digits);add('答えは',start,start+3);if(digits.length>=3){for(let i=0;i<digits.length;i++)add(digits[i],start+offset+i,start+offset+i+1)}else add(digits,start+offset,start+offset+digits.length);add('です。',start+part.indexOf('です。'),start+part.length);return}
  add(part,start,start+part.length);
 }
 for(const hit of text.matchAll(/[^。！？\n]+[。！？]?|[。！？]/g)){
  const part=hit[0].trim();
  if(part)parse(part,hit.index+hit[0].indexOf(part));
 }
 return result;
}
function voiceCatalog(){
 const texts=[
 'お客様、','それでは今日は何をして遊びますか？',GAME_PROMPT,...Object.values(TALK_BRIDGES),'お話ししてくれてありがとう。',INTRO,INTRO_BIO,INTRO_TOPIC.text,...Object.values(INTRO_TOPIC.replies).flat(),BREAK_PROMPT,CLOSE_PROMPT,'ダヴィンチです。','お客様、ダヴィンチです。','今日の天気予報はまだ確認できていません。','本日のお天気はまだ確認できておりません。','時間切れです。','完成です！','正しい文字を表示しました。',...CORRECT_REPLIES,...WRONG_REPLIES,
 'ところで、朝ごはんは食べましたか？','ところで、お昼ごはんは食べましたか？','ところで、晩ごはんは食べましたか？','ところで、お薬はもう飲みましたか？',
 '午前中は雨が降る可能性があります。','お出かけの時は傘があると安心ですね。','足元に気をつけてくださいね。',
 ...['晴れ','晴れ時々くもり','くもり','霧','雪','雷雨','雨'].flatMap(w=>['今日の天気予報は'+w+'です。','本日のお天気は'+w+'でございます。']),
 'こんにちは。今日もゆっくり楽しみましょうね。','正解！すばらしい！','大正解！お見事です。','よく分かりましたね！','よくわかりましたね！','残念！','惜しい！','正解！すばらしいです。','大丈夫。','完成！おめでとうございます！',
 ...Object.values(GREETINGS).flat(),...Object.values(RESPONSES.meal).flat(),...Object.values(RESPONSES.med).flat(),...RESPONSES.play,
 ...[...FRIENDLY_TOPICS,...PERSONAL_TOPICS,INHALER_GUIDANCE,FAMILY_NOTE_TOPIC].flatMap(t=>[t.text,...Object.values(t.replies).flat()]),
 ...SPECIAL_DAY_TOPICS.flatMap(t=>[t.text,...Object.values(t.replies).flat()]),
 ...Object.values(TIME_TOPICS).flat().flatMap(t=>[t.text,...Object.values(t.replies).flat()]),
 ...Object.values(QUIZZES).flat().map(q=>'大丈夫ですよ。答えは「'+q[1][q[2]]+'」です。'),
 ...[...Object.values(QUIZZES).flat(),...Object.values(IDIOMS).flat()].map(q=>'正解は「'+q[1][q[2]]+'」でした！')
 ];
 const keys=new Set(texts.flatMap(t=>voicePlan(t).map(v=>v.key)));
 for(const k of ['今日は','ただいま','答えは','です。','本日は','で','ただ今の時間は','只今のお時間は、'])keys.add(k);
 for(let i=1;i<=12;i++)keys.add(i+'月');
 for(let i=1;i<=31;i++)keys.add(i+'日');
 for(const w of '日月火水木金土'){keys.add(w+'曜日です。');keys.add(w+'曜日で、')}
 for(let i=0;i<24;i++)keys.add(i+'時');
 for(let i=0;i<60;i++){keys.add(i+'分です。');keys.add(i+'分でございます。')}
 for(let i=0;i<=99;i++)keys.add(String(i));
 // Render naturally connected name + sentence clips for the actual places where we address her.
 const nameTexts=[
  ...Object.values(GREETINGS).flat().map(g=>'お客様、'+g.replace(/^.*?[。！？]/,'')),
  ...[...Object.values(RESPONSES.meal).flat(),...Object.values(RESPONSES.med).flat(),
     ...[...FRIENDLY_TOPICS,...PERSONAL_TOPICS,INHALER_GUIDANCE,FAMILY_NOTE_TOPIC].flatMap(t=>Object.values(t.replies).flat()),
     ...SPECIAL_DAY_TOPICS.flatMap(t=>Object.values(t.replies).flat()),
     ...Object.values(TIME_TOPICS).flat().flatMap(t=>Object.values(t.replies).flat())].map(t=>'お客様、'+t),
  ...[...FRIENDLY_TOPICS,...PERSONAL_TOPICS,INHALER_GUIDANCE,FAMILY_NOTE_TOPIC].map(t=>t.text),...Object.values(TIME_TOPICS).flat().map(t=>t.text),
  GAME_PROMPT,'お客様、それでは今日は何をして遊びますか？',BREAK_PROMPT,CLOSE_PROMPT,'お客様、こんにちは。今日もゆっくり楽しみましょうね。'
 ];
 for(const t of [...nameTexts,...texts])for(const v of voicePlan(t,{joinName:true}))if(v.key!=='お客様、')keys.add(v.key);
 // Generate split sentence fragments and the same suffixes for ALL common readings.
 const suffixes=new Set(['','、']);
 for(const t of [...nameTexts,...texts])for(const v of splitNamedPlan(t)){
  if(v.nameSuffix!==undefined)suffixes.add(v.nameSuffix);
  else if(!/^[、。！？\s]+$/.test(v.key))keys.add(v.key);
 }
 for(const reading of NAME_READINGS)for(const suffix of suffixes)keys.add(nameAudioKey(reading,suffix));
 return [...keys].filter(Boolean).sort();
}
