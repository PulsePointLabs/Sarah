import {inspectReviewAudio,formatReviewDictation} from './reviewDictation.js';
// One owner for the annotation microphone. Permission, capture and transcription
// have separate states; canceled generations can never modify another draft.
export function createReviewMicrophone({getUserMedia,createRecorder,transcribe,onText,onState,onLevel=()=>{},createMeter,inspectAudio=inspectReviewAudio,previewMs=2000}){
  let generation=0,phase='idle',session=null;
  const state=(next,message='')=>{phase=next;onState(next,message);};
  const release=s=>{if(!s)return;clearInterval(s.timer);s.disposeMeter?.();s.disposeMeter=null;s.stream?.getTracks().forEach(track=>track.stop());};
  const current=s=>s&&s.id===generation;
  const apply=(s,text)=>{if(current(s)&&text){onText(text,s.last);s.last=text;}};
  const recognize=async(s,blob,final=false)=>{
    if(await inspectAudio(blob)===false)return '';
    if(!current(s))return '';
    return formatReviewDictation(await transcribe(blob,s.mime),{final});
  };
  const finish=async s=>{
    if(s.finishing)return;s.finishing=true;release(s);
    if(!current(s)){s.resolve('');return;}
    state('transcribing');
    try{if(!current(s))return;
      const blob=new Blob(s.chunks,{type:s.mime});
      const text=blob.size?await recognize(s,blob,true):'';
      if(!current(s))return;
      apply(s,text);state('idle',text||s.last?'':'No clear speech received. Check the microphone input or type your note.');s.resolve(text||s.last);
    }catch(error){if(current(s)){state('error',error.message||'Could not transcribe. Your note is kept.');s.resolve(s.last);}}
    finally{if(!current(s))s.resolve('');}
  };
  const api={
    get phase(){return phase;},
    async start(){
      if(['requesting','listening','transcribing'].includes(phase))return;
      const s={id:++generation,chunks:[],last:'',previousGuess:'',preview:null,finishing:false,previewSize:0};session=s;
      s.done=new Promise(resolve=>{s.resolve=resolve;});state('requesting');
      try{
        s.stream=await getUserMedia();if(!current(s)){release(s);return;}
        s.recorder=createRecorder(s.stream);s.mime=s.recorder.mimeType||'audio/webm';
        s.recorder.ondataavailable=event=>{if(current(s)&&event.data?.size)s.chunks.push(event.data);};
        s.recorder.onerror=event=>{if(current(s)){release(s);state('error',event.error?.message||'Microphone recording failed.');s.resolve('');}};
        s.recorder.onstop=()=>void finish(s);
        try{s.disposeMeter=createMeter?.(s.stream,value=>{if(current(s))onLevel(value);});}catch{/* Metering must never block capture. */}
        s.recorder.start(400);state('listening');
        s.timer=setInterval(()=>{
          if(!current(s)||phase!=='listening'||s.preview||!s.chunks.length||s.previewSize===s.chunks.length)return;
          s.previewSize=s.chunks.length;
          const blob=new Blob(s.chunks,{type:s.mime});
          s.preview=recognize(s,blob).then(text=>{if(!current(s)||phase!=='listening')return;
            // Only display complete sentences that survived a second listening pass.
            let agreed=0;
            while(agreed<text.length && text[agreed]===s.previousGuess[agreed])agreed++;
            const stable=text.slice(0,agreed).match(/^.*[.!?](?=\s|$)/u)?.[0];
            if(stable && stable.startsWith(s.last) && stable.length>s.last.length)apply(s,stable);
            s.previousGuess=text;}).catch(()=>{}).finally(()=>{s.preview=null;});
        },previewMs);
      }catch(error){release(s);if(current(s)){state('error',error.message||'Microphone access failed.');s.resolve('');}}
    },
    stop(){
      const s=session;if(!s)return Promise.resolve('');
      if(phase==='requesting'){++generation;release(s);s.resolve('');state('idle');return s.done;}
      if(phase==='listening'){
        state('transcribing');clearInterval(s.timer);
        if(s.recorder?.state!=='inactive')s.recorder.stop();else void finish(s);
        release(s);onLevel(0);
      }
      return s.done;
    },
    cancel(){const s=session;++generation;session=null;release(s);if(s?.recorder?.state&&s.recorder.state!=='inactive')s.recorder.stop();s?.resolve('');onLevel(0);state('idle');},
    toggle(){return ['requesting','listening','transcribing'].includes(phase)?api.stop():api.start();},
  };
  return api;
}

export function reviewMicrophoneMeter(stream,onLevel){
  const Context=globalThis.AudioContext||globalThis.webkitAudioContext;if(!Context)return;
  const context=new Context();void context.resume().catch(()=>{});
  const analyser=context.createAnalyser();analyser.fftSize=1024;context.createMediaStreamSource(stream).connect(analyser);
  const samples=new Float32Array(analyser.fftSize),timer=setInterval(()=>{analyser.getFloatTimeDomainData(samples);onLevel(Math.min(1,Math.sqrt(samples.reduce((sum,x)=>sum+x*x,0)/samples.length)*12));},100);
  return ()=>{clearInterval(timer);void context.close().catch(()=>{});};
}
