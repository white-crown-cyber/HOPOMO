// Voice calls: the microphone, the connection between the two devices and what the call screen shows.
import { create } from 'zustand'
import { toast } from '../components/toast'

export type Permission = 'none' | 'sent' | 'received' | 'allowed'
type Phase = 'idle' | 'calling' | 'incoming' | 'connecting' | 'talking'
type Info = { id: string; outgoing: boolean; answered: boolean; peerId: string; peerName: string; offer?: string; answer?: string }

async function api<T>(url: string, body?: unknown): Promise<T> {
  const res = await fetch(`/api/calls${url}`, {
    method: body ? 'POST' : 'GET', credentials: 'include',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  }).catch(() => { throw new Error('Could not reach the server. Check your connection.') })
  const data = (await res.json().catch(() => ({}))) as { message?: string }
  if (!res.ok) throw new Error(data.message ?? 'Something went wrong. Please try again.')
  return data as T
}

export const fetchPermission = (userId: string) => api<{ permission: Permission }>(`/permission/${userId}`).then((r) => r.permission)
export const setPermission = (userId: string, action: 'request' | 'allow' | 'off') => api<{ permission: Permission }>(`/permission/${userId}`, { action }).then((r) => r.permission)

type State = { phase: Phase; callId: string; peerId: string; peerName: string; muted: boolean; since: number; permissions: number }
const idle = { phase: 'idle' as Phase, callId: '', peerId: '', peerName: '', muted: false, since: 0 }
// "permissions" counts server changes, so an open chat knows to ask again.
export const useCall = create<State>(() => ({ ...idle, permissions: 0 }))

let connection: RTCPeerConnection | null = null
let microphone: MediaStream | null = null
let context: AudioContext | null = null
let offered = '' // the other side's offer while their call rings here
let busy = false // setting a call up, so a late server answer is not applied to it
export const remote = new Audio()

// The voice enhancer for live calls: echo and noise removal by the browser, then rumble out,
// a little more clarity, and a steady loudness.
async function capture(): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia || !('RTCPeerConnection' in window)) throw new Error('This browser cannot make voice calls.')
  context = new AudioContext() // made at once, while the tap still counts
  microphone = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } })
    .catch(() => { throw new Error('Allow the microphone to make voice calls.') })
  await context.resume().catch(() => {})
  if (context.state !== 'running') return microphone
  const low = new BiquadFilterNode(context, { type: 'highpass', frequency: 90 })
  const clear = new BiquadFilterNode(context, { type: 'peaking', frequency: 2800, Q: 0.9, gain: 3 })
  const level = new DynamicsCompressorNode(context, { threshold: -24, knee: 12, ratio: 3, attack: 0.005, release: 0.2 })
  const out = context.createMediaStreamDestination()
  context.createMediaStreamSource(microphone).connect(low).connect(clear).connect(level).connect(out)
  return out.stream
}

async function prepare() {
  const { iceServers } = await api<{ iceServers: RTCIceServer[] }>('')
  const sound = await capture()
  const peer = new RTCPeerConnection({ iceServers })
  sound.getTracks().forEach((track) => peer.addTrack(track, sound))
  peer.ontrack = (event) => { remote.srcObject = event.streams[0]; void remote.play().catch(() => {}) }
  peer.onconnectionstatechange = () => {
    if (peer !== connection) return
    if (peer.connectionState === 'connected' && useCall.getState().phase !== 'talking') useCall.setState({ phase: 'talking', since: Date.now() })
    if (peer.connectionState === 'failed') { toast('The call could not connect on this network.'); void hangUp() }
  }
  connection = peer
  return peer
}

// Sends one complete description, after the device has found its addresses (or a short wait).
function described(peer: RTCPeerConnection): Promise<string> {
  return new Promise((resolve) => {
    const done = () => resolve(peer.localDescription!.sdp)
    if (peer.iceGatheringState === 'complete') done()
    else {
      peer.addEventListener('icegatheringstatechange', () => { if (peer.iceGatheringState === 'complete') done() })
      setTimeout(done, 3000)
    }
  })
}

function clear() {
  connection?.close()
  connection = null
  microphone?.getTracks().forEach((t) => t.stop())
  microphone = null
  void context?.close().catch(() => {})
  context = null
  remote.srcObject = null
  offered = ''
  useCall.setState(idle)
}

const fail = (error: unknown) => { toast(error instanceof Error ? error.message : 'The call could not start.'); clear() }

export async function call(peerId: string, peerName: string) {
  if (useCall.getState().phase !== 'idle') return
  busy = true
  useCall.setState({ phase: 'calling', peerId, peerName })
  try {
    const peer = await prepare()
    await peer.setLocalDescription(await peer.createOffer())
    const { id } = await api<{ id: string }>(`/start/${peerId}`, { offer: await described(peer) })
    // Cancelled while the call was still being set up.
    if (connection !== peer) void api(`/${id}/end`, {}).catch(() => {})
    else useCall.setState({ callId: id })
  } catch (error) {
    fail(error)
  } finally {
    busy = false
  }
}

export async function accept() {
  const { phase, callId } = useCall.getState()
  if (phase !== 'incoming') return
  busy = true
  useCall.setState({ phase: 'connecting' })
  try {
    const offer = offered
    const peer = await prepare()
    await peer.setRemoteDescription({ type: 'offer', sdp: offer })
    await peer.setLocalDescription(await peer.createAnswer())
    await api(`/${callId}/answer`, { answer: await described(peer) })
  } catch (error) {
    fail(error)
    void api(`/${callId}/end`, {}).catch(() => {})
  } finally {
    busy = false
  }
}

export async function hangUp() {
  const { callId } = useCall.getState()
  clear()
  if (callId) await api(`/${callId}/end`, {}).catch(() => {})
}

export function toggleMute() {
  const muted = !useCall.getState().muted
  microphone?.getAudioTracks().forEach((t) => { t.enabled = !muted })
  useCall.setState({ muted })
}

// Asks the server where my call stands.
export async function checkCall() {
  const { phase, callId } = useCall.getState()
  const holding = phase === 'calling' || phase === 'connecting' || phase === 'talking'
  if (busy || (phase === 'calling' && !callId)) return
  const data = await api<{ call: Info | null }>(holding ? `?held=${callId}` : '').catch(() => null)
  if (!data || busy || useCall.getState().callId !== callId) return
  const info = data.call
  if (phase === 'idle' || phase === 'incoming') {
    if (info && !info.outgoing && !info.answered && info.offer) {
      offered = info.offer
      useCall.setState({ phase: 'incoming', callId: info.id, peerId: info.peerId, peerName: info.peerName })
    } else if (phase === 'incoming') clear()
  } else if (!info || info.id !== callId) {
    toast('Call ended.')
    clear()
  } else if (phase === 'calling' && info.answer && connection?.signalingState === 'have-local-offer') {
    useCall.setState({ phase: 'connecting' })
    await connection.setRemoteDescription({ type: 'answer', sdp: info.answer }).catch(fail)
  }
}

export const relayChanged = () => {
  useCall.setState((s) => ({ permissions: s.permissions + 1 }))
  void checkCall()
}
