// Original, quiet synth chords and wind. No audio graph until a guest opts in.
export function makeSoundscape() {
  const audio = new AudioContext()
  const out = audio.createGain()
  out.gain.value = 0
  out.connect(audio.destination)
  const echo = audio.createDelay()
  echo.delayTime.value = 0.422
  const decay = audio.createGain()
  decay.gain.value = 0.37
  echo.connect(decay).connect(echo)
  decay.connect(out)
  function tone(
    hz: number,
    at: number,
    length: number,
    volume: number,
    attack: number,
    pan: number,
  ) {
    const o = audio.createOscillator(),
      gain = audio.createGain(),
      stereo = audio.createStereoPanner()
    o.frequency.value = hz
    gain.gain.setValueAtTime(0.0001, at)
    gain.gain.exponentialRampToValueAtTime(volume, at + attack)
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length)
    stereo.pan.value = pan
    o.connect(gain).connect(stereo)
    stereo.connect(out)
    stereo.connect(echo)
    o.start(at)
    o.stop(at + length)
  }
  const wind = audio.createBufferSource(),
    sound = audio.createBuffer(1, audio.sampleRate * 4, audio.sampleRate)
  const data = sound.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  wind.buffer = sound
  const low = audio.createBiquadFilter()
  low.type = 'lowpass'
  low.frequency.value = 360
  const breeze = audio.createGain()
  breeze.gain.value = 0.15
  wind.loop = true
  wind.connect(low).connect(breeze).connect(out)
  wind.start()
  const chords = [
    [55, 62, 66, 69],
    [52, 59, 62, 66],
    [50, 57, 61, 64],
    [54, 57, 62, 69],
  ]
  const hz = (n: number) => 440 * Math.pow(2, (n - 69) / 12)
  let next = audio.currentTime + 0.06,
    bar = 0
  function play() {
    if (audio.state === 'suspended' || audio.currentTime + 0.4 < next) return
    const chord = chords[bar % 4]
    const start = Math.max(next, audio.currentTime)
    chord.forEach((note, i) => {
      tone(hz(note - 12), start, 8, 0.09, 1.9, ((i % 2) - 0.5) * 0.76)
      tone(hz(note - 12) * 1.003, start, 9, 0.045, 2, (0.5 - (i % 2)) * 0.78)
    })
    for (const [n, i] of [1, 3, 2, 0, 1, 2].entries())
      tone(hz(chord[i] + 12), start + n * 0.75, 2.8, 0.03, 0.028, Math.cos(n) * 0.5)
    bar++
    next = start + 6
  }
  const id = window.setInterval(play, 160)
  const resume = () => {
    if (!document.hidden) void audio.resume()
    else void audio.suspend()
  }
  document.addEventListener('visibilitychange', resume)
  resume()
  play()
  out.gain.linearRampToValueAtTime(0.5, audio.currentTime + 1)
  return () => {
    clearInterval(id)
    document.removeEventListener('visibilitychange', resume)
    out.gain.cancelScheduledValues(audio.currentTime)
    out.gain.setTargetAtTime(0, audio.currentTime, 0.04)
    setTimeout(() => {
      void audio.close()
    }, 210)
  }
}
