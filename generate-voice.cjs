// Run automatically on GitHub's Linux runner. No API key is required.
const fs=require('fs'),path=require('path'),vm=require('vm'),crypto=require('crypto'),{spawnSync}=require('child_process');
const out=process.argv[2]||'_site',base='http://127.0.0.1:10101';
const codes=['data.js','voice.js'].map(f=>fs.readFileSync(f,'utf8')).join('\n');
const keys=vm.runInNewContext(codes+'\nvoiceCatalog()');
const voiceDir=path.join(out,'voices');fs.mkdirSync(voiceDir,{recursive:true});
async function request(url,opts={}){const r=await fetch(base+url,{...opts,signal:AbortSignal.timeout(180000)});if(!r.ok)throw Error(r.status+' '+url+' '+(await r.text()).slice(0,300));return r}
async function main(){
 const speakers=await (await request('/speakers')).json();
 const modelUuid='098d4e66-2faf-4a00-889c-a1d2f05bde78',speakerUuid='85b2a5f7-ef71-4c4c-846d-71fe8d7b6fa9';
 const selected=speakers.find(s=>s.speaker_uuid===speakerUuid);
 const speaker=selected?.styles.find(s=>s.name==='ノーマル')||selected?.styles[0];
 if(!speaker||!Number.isInteger(speaker.id))throw Error('指定の Shinjou Tomoharu が見つかりません: '+JSON.stringify(speakers.map(s=>[s.name,s.speaker_uuid])));
 console.log('AivisSpeech style:',speaker.id,selected.name,speaker.name);
 const manifest={version:2,credit:'AivisSpeech:Shinjou Tomoharu',license:'ACML-NC 1.0',modelUuid,speakerUuid,clips:{}};
 let i=0;
 for(const key of keys){
  const name=crypto.createHash('sha256').update('aivis-shinjou-v1|'+key).digest('hex').slice(0,20)+'.mp3',dest=path.join(voiceDir,name);
  if(!fs.existsSync(dest)||fs.statSync(dest).size<128){
   const dayReadings={'1日':'ついたち','2日':'ふつか','3日':'みっか','4日':'よっか','5日':'いつか','6日':'むいか','7日':'なのか','8日':'ようか','9日':'ここのか','10日':'とおか','14日':'じゅうよっか','20日':'はつか','24日':'にじゅうよっか'};
   const text=dayReadings[key]||key.replaceAll('惠子さん','けいこさん');
   const query=await (await request('/audio_query?'+new URLSearchParams({text,speaker:speaker.id}),{method:'POST'})).json();
   query.speedScale=.90;query.prePhonemeLength=.035;query.postPhonemeLength=.075;query.volumeScale=1.0;
   const wav=Buffer.from(await (await request('/synthesis?'+new URLSearchParams({speaker:speaker.id}),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(query)})).arrayBuffer());
   const ff=spawnSync('ffmpeg',['-hide_banner','-loglevel','error','-f','wav','-i','pipe:0','-ac','1','-ar','24000','-codec:a','libmp3lame','-b:a','40k','-y',dest],{input:wav});
   if(ff.status!==0||!fs.existsSync(dest)||fs.statSync(dest).size<128)throw Error('MP3 error '+key+' '+String(ff.stderr));
  }
  manifest.clips[key]='voices/'+name;
  if(++i%20===0||i===keys.length)console.log(i+'/'+keys.length+' 音声生成完了');
 }
 fs.writeFileSync(path.join(out,'voice-manifest.json'),JSON.stringify(manifest));
 console.log('Generated '+keys.length+' clips.');
}
main().catch(e=>{console.error(e);process.exitCode=1});
