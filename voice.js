// Shared between the web app and the offline audio generator.
// Each entry includes its position in the text, so captions can follow the audio.
function voicePlan(text,{joinName=false}={}){
 const result=[];
 function add(key,start,end){if(key)result.push({key,start,end})}
 function parse(part,start){
  if(!joinName&&part.startsWith('惠子さん、')){add('惠子さん、',start,start+5);parse(part.slice(5),start+5);return}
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
 '惠子さん、','それでは今日は何をして遊びますか？','お話ししてくれてありがとう。',INTRO,BREAK_PROMPT,CLOSE_PROMPT,
 'ところで、朝ごはんは食べましたか？','ところで、お昼ごはんは食べましたか？','ところで、晩ごはんは食べましたか？','ところで、お薬はもう飲みましたか？',
 '午前中は雨が降る可能性があります。','お出かけの時は傘があると安心ですね。','足元に気をつけてくださいね。',
 ...['晴れ','晴れ時々くもり','くもり','霧','雪','雷雨','雨'].map(w=>'今日の天気予報は'+w+'です。'),
 'こんにちは。今日もゆっくり楽しみましょうね。','正解！すばらしい！','大正解！お見事です。','よく分かりましたね！','よくわかりましたね！','残念！','惜しい！','正解！すばらしいです。','大丈夫。','完成！おめでとうございます！',
 ...Object.values(GREETINGS).flat(),...Object.values(RESPONSES.meal).flat(),...Object.values(RESPONSES.med).flat(),...RESPONSES.play,
 ...FRIENDLY_TOPICS.flatMap(t=>[t.text,...Object.values(t.replies).flat()]),
 ...Object.values(TIME_TOPICS).flat().flatMap(t=>[t.text,...Object.values(t.replies).flat()]),
 ...Object.values(QUIZZES).flat().map(q=>'大丈夫ですよ。答えは「'+q[1][q[2]]+'」です。'),
 ...[...Object.values(QUIZZES).flat(),...Object.values(IDIOMS).flat()].map(q=>'正解は「'+q[1][q[2]]+'」でした！')
 ];
 const keys=new Set(texts.flatMap(t=>voicePlan(t).map(v=>v.key)));
 for(const k of ['今日は','ただいま','答えは','です。'])keys.add(k);
 for(let i=1;i<=12;i++)keys.add(i+'月');
 for(let i=1;i<=31;i++)keys.add(i+'日');
 for(const w of '日月火水木金土')keys.add(w+'曜日です。');
 for(let i=0;i<24;i++)keys.add(i+'時');
 for(let i=0;i<60;i++)keys.add(i+'分です。');
 for(let i=0;i<=99;i++)keys.add(String(i));
 // Render naturally connected name + sentence clips for the actual places where we address her.
 const nameTexts=[
  ...Object.values(GREETINGS).flat().map(g=>'惠子さん、'+g.replace(/^.*?[。！？]/,'')),
  ...[...Object.values(RESPONSES.meal).flat(),...Object.values(RESPONSES.med).flat(),
     ...FRIENDLY_TOPICS.flatMap(t=>Object.values(t.replies).flat()),
     ...Object.values(TIME_TOPICS).flat().flatMap(t=>Object.values(t.replies).flat())].map(t=>'惠子さん、'+t),
  ...FRIENDLY_TOPICS.map(t=>t.text),...Object.values(TIME_TOPICS).flat().map(t=>t.text),
  '惠子さん、それでは今日は何をして遊びますか？',BREAK_PROMPT,CLOSE_PROMPT,'惠子さん、こんにちは。今日もゆっくり楽しみましょうね。'
 ];
 for(const t of nameTexts)for(const v of voicePlan(t,{joinName:true}))if(v.key!=='惠子さん、')keys.add(v.key);
 return [...keys].filter(Boolean).sort();
}
