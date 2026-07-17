const MIME = 'audio/webm;codecs=opus';

// Manages one channel's live connection: the control websocket, the
// push-to-talk microphone recorder, and playback of whoever else is
// currently transmitting. One MediaSource/SourceBuffer pair is created per
// "transmission" (press-to-release), since each MediaRecorder session starts
// its own webm stream and can't be appended onto a previous one.
export class AudioClient {
  constructor({ wsUrl, token, channelId, onEvent }) {
    this.onEvent = onEvent || (() => {});
    this.ws = new WebSocket(`${wsUrl}?token=${encodeURIComponent(token)}&channelId=${channelId}`);
    this.ws.binaryType = 'arraybuffer';
    this.recorder = null;
    this.stream = null;
    this.wantsToTalk = false;

    this.audioEl = new Audio();
    this.audioEl.autoplay = true;
    this.mediaSource = null;
    this.sourceBuffer = null;
    this.appendQueue = [];
    this.playbackUserId = null;

    this.ws.onmessage = (evt) => this._handleMessage(evt);
    this.ws.onclose = () => this.onEvent({ type: 'disconnected' });
    this.ws.onerror = () => this.onEvent({ type: 'ws_error' });
  }

  _handleMessage(evt) {
    if (evt.data instanceof ArrayBuffer) {
      this._appendPlayback(evt.data);
      return;
    }
    let msg;
    try {
      msg = JSON.parse(evt.data);
    } catch {
      return;
    }
    if (msg.type === 'speaking_started') this._beginPlayback(msg.userId);
    if (msg.type === 'speaking_stopped') this._endPlayback(msg.userId);
    if (msg.type === 'force_stop') this.stopTalking();
    if (msg.type === 'floor_granted' && this._pendingStart) {
      this._pendingStart = false;
      this._startRecording();
    }
    if (msg.type === 'floor_denied') {
      this._pendingStart = false;
      this.wantsToTalk = false;
    }
    this.onEvent(msg);
  }

  _beginPlayback(userId) {
    this._endPlayback();
    if (!('MediaSource' in window) || !MediaSource.isTypeSupported(MIME)) return;
    this.playbackUserId = userId;
    this.mediaSource = new MediaSource();
    this.audioEl.src = URL.createObjectURL(this.mediaSource);
    this.mediaSource.addEventListener(
      'sourceopen',
      () => {
        this.sourceBuffer = this.mediaSource.addSourceBuffer(MIME);
        this.sourceBuffer.addEventListener('updateend', () => this._pumpQueue());
        this._pumpQueue();
      },
      { once: true }
    );
    this.audioEl.play().catch(() => {});
  }

  _appendPlayback(chunk) {
    this.appendQueue.push(chunk);
    this._pumpQueue();
  }

  _pumpQueue() {
    if (!this.sourceBuffer || this.sourceBuffer.updating || this.appendQueue.length === 0) return;
    this.sourceBuffer.appendBuffer(this.appendQueue.shift());
  }

  _endPlayback(userId) {
    if (userId && userId !== this.playbackUserId) return;
    this.playbackUserId = null;
    this.appendQueue = [];
    if (this.mediaSource && this.mediaSource.readyState === 'open') {
      try {
        this.mediaSource.endOfStream();
      } catch {
        // ignore
      }
    }
    this.mediaSource = null;
    this.sourceBuffer = null;
  }

  pressToTalk() {
    if (this.wantsToTalk) return;
    this.wantsToTalk = true;
    // recording actually begins once the server grants the floor (see _handleMessage)
    this._pendingStart = true;
    this.ws.send(JSON.stringify({ type: 'start_talk' }));
  }

  async _startRecording() {
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (err) {
      this.onEvent({ type: 'mic_error', message: err.message });
      this.wantsToTalk = false;
      this.ws.send(JSON.stringify({ type: 'stop_talk' }));
      return;
    }
    if (!this.wantsToTalk) {
      this.stream.getTracks().forEach((t) => t.stop());
      return;
    }
    this.recorder = new MediaRecorder(this.stream, { mimeType: MIME });
    this.recorder.ondataavailable = async (e) => {
      if (e.data.size === 0 || this.ws.readyState !== WebSocket.OPEN) return;
      this.ws.send(await e.data.arrayBuffer());
    };
    this.recorder.start(200);
  }

  stopTalking() {
    if (!this.wantsToTalk) return;
    this.wantsToTalk = false;
    this._pendingStart = false;
    if (this.recorder && this.recorder.state !== 'inactive') this.recorder.stop();
    if (this.stream) this.stream.getTracks().forEach((t) => t.stop());
    this.recorder = null;
    this.stream = null;
    if (this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'stop_talk' }));
    }
  }

  close() {
    this.stopTalking();
    this._endPlayback();
    this.ws.close();
  }
}
