import {cleanWhisperTranscript} from '../utils/whisperTranscript.js';

// Only repair short coordinated fragments; never paraphrase clinical wording.
export function smoothReviewDictation(raw) {
  if (/^\s*(?:example[\s,.!?]*){2,}\s*$/i.test(String(raw||''))) return '';
  const text = cleanWhisperTranscript(raw).replace(/\.\s+(And|Or)\s+([^.!?]+)([.!?]|$)/g,(whole,join,tail,end)=>{
    if(tail.trim().split(/\s+/).length>6 || /\b(is|are|was|were|has|have|had|will|can|could|should|would)\b/i.test(tail))return whole;
    return ` ${join.toLowerCase()} ${tail}${end}`;
  });
  // Preserve literal descriptions like "engulfed by the sleeve".
  const corrected = text.replace(/(\b(?:glans|shaft|penis)\s+(?:(?:is|was|appears|looks|seems|remains|to|be|more|less|still|slightly|partially|fully)\s+)+)engulfed\b(?!\s+(?:by|in)\b)/gi, '$1engorged');
  return formatReviewDictation(corrected);
}

// Revise the current spoken span while preserving typing before/after it.
export function mergeReviewDictation(previous, lastTranscript, transcript) {
  if(!transcript)return previous;
  if(lastTranscript){
    const at=previous.lastIndexOf(lastTranscript);
    if(at>=0)return previous.slice(0,at)+transcript+previous.slice(at+lastTranscript.length);
    // The user edited the spoken text: retain those edits, append only new speech.
    const before=lastTranscript.split(/\s+/),after=transcript.split(/\s+/);
    let common=0;while(common<before.length&&common<after.length&&before[common]===after[common])common++;
    if(common===0)return previous;
    transcript=after.slice(common).join(' ');
    if(!transcript)return previous;
  }
  return previous.trim()?`${previous.trim()} ${transcript}`:transcript;
}

// Keep the recognizer's wording and punctuation; repair only presentation.
export function formatReviewDictation(value, { final = false } = {}) {
  let text = String(value || '').trim().replace(/\s+([,.;:!?])/g, '$1');
  text = text.replace(/(^|[.!?]\s+)(["“'‘(]*)(\p{Ll})/gu, (_, start, quote, letter) => start + quote + letter.toUpperCase());
  text = text.replace(/\bi\b/g, 'I');
  if (final && text && !/[.!?…]["”'’)?\]]*$/.test(text)) text += '.';
  return text;
}

// Inspect decoded recording samples, not the unreliable live input meter.
// Unknown/unsupported decoding falls through to the configured recognizer.
export function reviewAudioHasSignal(channels, sampleRate) {
  if (!channels.length || !sampleRate) return null;
  const frameSize = Math.max(1, Math.round(sampleRate * .02));
  let activeSamples = 0;
  const levels = [];
  for (let start = 0; start < channels[0].length; start += frameSize) {
    const count = Math.min(frameSize, channels[0].length - start);
    let strongest = 0;
    for (const channel of channels) {
      let energy = 0;
      for (let i = start; i < start + count; i++) energy += channel[i] ** 2;
      strongest = Math.max(strongest, Math.sqrt(energy / count));
    }
    levels.push(strongest);
    if (strongest > .001) activeSamples += count;
  }
  if (activeSamples / sampleRate < .1) return false;
  levels.sort((a, b) => a - b);
  const floor = levels[Math.floor((levels.length - 1) * .1)];
  const typicalPeak = levels[Math.floor((levels.length - 1) * .9)];
  // Low, steady room noise is not an utterance. Keep quiet speech with an
  // audible rise/fall; do not apply a hard live-meter threshold to the input.
  if (typicalPeak < .006 && typicalPeak < Math.max(.001, floor) * 1.8) return false;
  return true;
}

export async function inspectReviewAudio(blob) {
  const Context = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!Context?.prototype?.decodeAudioData) return null;
  let context;
  try {
    context = new Context();
    const audio = await context.decodeAudioData(await blob.arrayBuffer());
    return reviewAudioHasSignal(Array.from({ length: audio.numberOfChannels }, (_, i) => audio.getChannelData(i)), audio.sampleRate);
  } catch { return null; }
  finally { if (context) void context.close().catch(() => {}); }
}
