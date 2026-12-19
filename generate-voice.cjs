// Run on GitHub Actions. VOICEVOX Nemo (male 2, normal), no API key.
const fs=require('fs'),path=require('path'),vm=require('vm'),crypto=require('crypto'),{spawnSync}=require('child_process');
const CREDIT='VOICEVOX Nemo:男声2（CV:かちょゴリラ）',SPEAKER_ID=10000,PROFILE='nemo-male2-v2';
const keys=vm.runInNewContext(['data.js','voice.js'].map(f=>fs.readFileSync(path.join(__dirname,f),'utf8')).join('\n')+'\nvoiceCatalog()');
const base=process.env.VOICE_ENGINE_URL||'http://127.0.0.1:50021';
function selectSpeaker(speakers){
 const selected=speakers.find(s=>/^(男声|男性)\s*[2２]$/.test(s.name)&&s.styles?.some(t=>t.id===SPEAKER_ID&&t.name==='ノーマル'));
 if(!selected)throw Error('VOICEVOX Nemo 男声2が見つかりません: '+JSON.stringify(speakers.map(s=>[s.name,s.styles])));
 return selected.styles.find(t=>t.id===SPEAKER_ID);
}
function voiceText(key){
 const dayReadings={'1日':'ついたち','2日':'ふつか','3日':'みっか','4日':'よっか','5日':'いつか','6日':'むいか','7日':'なのか','8日':'ようか','9日':'ここのか','10日':'とおか','14日':'じゅうよっか','20日':'はつか','24日':'にじゅうよっか'};
 return dayReadings[key]||key.replaceAll('IQ','アイキュー').replaceAll('O型','オー型');
}
function tuneQuery(query,key){
 query.speedScale=1;query.pitchScale=0;query.intonationScale=1;query.volumeScale=1;
 query.prePhonemeLength=.06;
 // Sentence endings get a half-second pause, but fragments used for dates/time stay connected.
 query.postPhonemeLength=/[。！？]$/.test(key)?.50:/、$/.test(key)?.35:.035;
 query.pauseLength=.5;query.pauseLengthScale=1;
 // Older engines may ignore the optional pauseLength; set explicit punctuation pauses too.
 for(const phrase of query.accent_phrases||[])if(phrase.pause_mora)phrase.pause_mora.vowel_length=.5;
 return query;
}
function clipName(key){return crypto.createHash('sha256').update(PROFILE+'|'+key).digest('hex').slice(0,20)+'.mp3'}
async function request(url,opts={}){const r=await fetch(base+url,{...opts,signal:AbortSignal.timeout(180000)});if(!r.ok)throw Error(r.status+' '+url+' '+(await r.text()).slice(0,300));return r}
function verify(out){
 const m=JSON.parse(fs.readFileSync(path.join(out,'voice-manifest.json'),'utf8'));
 if(m.appBuild!==38||m.credit!==CREDIT||m.speakerId!==SPEAKER_ID||m.profile!==PROFILE||m.settings?.speedScale!==1||m.settings?.pitchScale!==0||m.settings?.intonationScale!==1)throw Error('違う音声モデルです');
 for(const k of keys){const expected='voices/'+clipName(k);if(m.clips[k]!==expected||fs.statSync(path.join(out,expected)).size<128)throw Error('音声欠落: '+k);}
 console.log('Verified '+keys.length+' clips, '+m.credit);
}
async function main(out){
 const speaker=selectSpeaker(await (await request('/speakers')).json());
 console.log(CREDIT,speaker.id);
 const voiceDir=path.join(out,'voices');fs.mkdirSync(voiceDir,{recursive:true});
 const manifest={version:3,appBuild:38,credit:CREDIT,profile:PROFILE,speakerId:SPEAKER_ID,settings:{speedScale:1,pitchScale:0,intonationScale:1,sentencePause:.5},clips:{}};
 let i=0;
 for(const key of keys){
  const name=clipName(key),dest=path.join(voiceDir,name);
  if(!fs.existsSync(dest)||fs.statSync(dest).size<128){
   const query=tuneQuery(await (await request('/audio_query?'+new URLSearchParams({text:voiceText(key),speaker:speaker.id}),{method:'POST'})).json(),key);
   const wav=Buffer.from(await (await request('/synthesis?'+new URLSearchParams({speaker:speaker.id}),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(query)})).arrayBuffer());
   // Encode without trimming silence: the pauses are part of each recorded utterance.
   const ff=spawnSync('ffmpeg',['-hide_banner','-loglevel','error','-f','wav','-i','pipe:0','-ac','1','-ar','24000','-af','volume=1.35,alimiter=limit=0.95:level=false','-codec:a','libmp3lame','-b:a','40k','-y',dest],{input:wav});
   if(ff.status!==0||!fs.existsSync(dest)||fs.statSync(dest).size<128)throw Error('MP3 error '+key+' '+String(ff.stderr));
  }
  manifest.clips[key]='voices/'+name;
  if(++i%20===0||i===keys.length)console.log(i+'/'+keys.length+' 音声生成完了');
 }
 fs.writeFileSync(path.join(out,'voice-manifest.json'),JSON.stringify(manifest));
 verify(out);
}
module.exports={selectSpeaker,voiceText,tuneQuery,clipName,verify,keys,CREDIT,SPEAKER_ID,PROFILE};
if(require.main===module){if(process.argv[2]==='--verify')verify(process.argv[3]||'_site');else main(process.argv[2]||'_site').catch(e=>{console.error(e);process.exitCode=1});}
