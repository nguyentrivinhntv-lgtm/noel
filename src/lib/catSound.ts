/**
 * Synthesizes a soft, cute kitten "Meow~" using Web Audio API formant filtering
 * and gentle pitch glide—no external audio asset required.
 */
export function playKittenMeow(ctx: AudioContext, masterVolume = 0.8) {
  if (ctx.state !== 'running' || masterVolume <= 0.01) return;

  const now = ctx.currentTime;
  const duration = 0.62;
  const peakGain = Math.min(0.22, 0.16 * masterVolume);

  // Primary voice (warm triangle) + subtle harmonic octave (sine)
  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  osc1.type = 'triangle';
  osc2.type = 'sine';

  // Pitch contour: gentle rise "me-" -> sweet falling "-ow~"
  osc1.frequency.setValueAtTime(530, now);
  osc1.frequency.exponentialRampToValueAtTime(790, now + 0.14);
  osc1.frequency.exponentialRampToValueAtTime(660, now + 0.32);
  osc1.frequency.exponentialRampToValueAtTime(465, now + duration);

  osc2.frequency.setValueAtTime(1060, now);
  osc2.frequency.exponentialRampToValueAtTime(1580, now + 0.14);
  osc2.frequency.exponentialRampToValueAtTime(1320, now + 0.32);
  osc2.frequency.exponentialRampToValueAtTime(930, now + duration);

  // Subtle vibrato LFO for natural vocal warmth
  const lfo = ctx.createOscillator();
  const lfoGain = ctx.createGain();
  lfo.frequency.setValueAtTime(6.5, now);
  lfoGain.gain.setValueAtTime(11, now);
  lfo.connect(lfoGain);
  lfoGain.connect(osc1.frequency);

  // Formant bandpass + warm lowpass to shape vowel "e-a-o"
  const formant = ctx.createBiquadFilter();
  formant.type = 'bandpass';
  formant.Q.setValueAtTime(2.6, now);
  formant.frequency.setValueAtTime(920, now);
  formant.frequency.exponentialRampToValueAtTime(1680, now + 0.15);
  formant.frequency.exponentialRampToValueAtTime(840, now + duration);

  const warmth = ctx.createBiquadFilter();
  warmth.type = 'lowpass';
  warmth.frequency.setValueAtTime(2800, now);

  const subGain1 = ctx.createGain();
  subGain1.gain.setValueAtTime(0.8, now);
  const subGain2 = ctx.createGain();
  subGain2.gain.setValueAtTime(0.28, now);

  // Smooth amplitude envelope
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, now);
  env.gain.linearRampToValueAtTime(peakGain, now + 0.055);
  env.gain.linearRampToValueAtTime(peakGain * 0.85, now + 0.24);
  env.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc1.connect(subGain1);
  osc2.connect(subGain2);
  subGain1.connect(formant);
  subGain2.connect(formant);
  formant.connect(warmth);
  warmth.connect(env);
  env.connect(ctx.destination);

  lfo.start(now);
  osc1.start(now);
  osc2.start(now);

  lfo.stop(now + duration + 0.04);
  osc1.stop(now + duration + 0.04);
  osc2.stop(now + duration + 0.04);
}
