// Short, optional tones at the boundaries between steps.
export function brewSound() {
  let audio, enabled=true;
  try {enabled=localStorage.getItem('bloom-brew-sound')!=='off';} catch {}
  function unlock() {
    if (!enabled) return;
    try {
      const Context=window.AudioContext || window.webkitAudioContext;
      if (!Context) return;
      audio ||= new Context();
      if(audio.state==='suspended') void audio.resume().catch(()=>{});
    } catch { /* The guide also works silently. */ }
  }
  function note(hz,delay,level=.05) {
    if (!enabled || !audio || audio.state!=='running') return;
    const at=audio.currentTime+delay, osc=audio.createOscillator(), gain=audio.createGain();
    osc.frequency.value=hz;
    gain.gain.setValueAtTime(0,at);
    gain.gain.linearRampToValueAtTime(level,at+.013);
    gain.gain.exponentialRampToValueAtTime(.0001,at+.54);
    osc.connect(gain);gain.connect(audio.destination);
    osc.start(at);osc.stop(at+.56);
  }
  function close() {
    if (audio) void audio.close().catch(()=>{});
    audio=null;
  }
  return {
    unlock,close,
    cue(mode) {
      if (mode==='countdown') return;
      note(mode==='wait'?440:659.25,0);
      if (mode==='done') note(987.77,.12);
    },
    tick(){note(523.25,0,.033);},
    get enabled(){return enabled;},
    toggle(){
      enabled=!enabled;
      try {localStorage.setItem('bloom-brew-sound',enabled?'on':'off');} catch {}
      if (enabled) unlock();
      else close();
    }
  };
}
