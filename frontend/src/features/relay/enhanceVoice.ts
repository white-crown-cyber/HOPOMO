// Cleans up the microphone while it records, so a voice message is clearer with no wait afterwards:
// low rumble is cut, speech is lifted a little and loud and quiet parts are evened out.

export interface Voice { stream: MediaStream; close: () => void }

/** Ask the browser for its own noise, echo and volume handling too. */
export const MICROPHONE: MediaStreamConstraints = {
  audio: { noiseSuppression: true, echoCancellation: true, autoGainControl: true },
}

export async function enhanceVoice(input: MediaStream): Promise<Voice> {
  let context: AudioContext | undefined
  try {
    context = new AudioContext()
    await context.resume()
    if (context.state !== 'running') throw new Error('Audio is not available.')

    const rumble = new BiquadFilterNode(context, { type: 'highpass', frequency: 90 })
    const clarity = new BiquadFilterNode(context, { type: 'peaking', frequency: 3000, Q: 0.9, gain: 3 })
    const even = new DynamicsCompressorNode(context, { threshold: -28, knee: 18, ratio: 3, attack: 0.005, release: 0.2 })
    const limit = new DynamicsCompressorNode(context, { threshold: -3, knee: 0, ratio: 20, attack: 0.001, release: 0.1 })
    const output = new MediaStreamAudioDestinationNode(context, { channelCount: 1 })
    context.createMediaStreamSource(input).connect(rumble).connect(clarity).connect(even).connect(limit).connect(output)

    const running = context
    return { stream: output.stream, close: () => void running.close() }
  } catch {
    // A browser that cannot process audio still records the plain microphone.
    void context?.close()
    return { stream: input, close: () => {} }
  }
}
