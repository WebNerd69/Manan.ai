class MananAudioCaptureProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.frames = [];
    this.frameCount = 0;
    this.batchSize = 2048;
    this.port.onmessage = (event) => {
      if (event.data?.type === "flush") this.flush();
    };
  }

  flush() {
    if (this.frameCount > 0) {
      const samples = new Float32Array(this.frameCount);
      let cursor = 0;
      for (const frame of this.frames) {
        samples.set(frame, cursor);
        cursor += frame.length;
      }
      this.port.postMessage({ type: "samples", samples }, [samples.buffer]);
      this.frames = [];
      this.frameCount = 0;
    }
    this.port.postMessage({ type: "flushed" });
  }

  process(inputs, outputs) {
    const input = inputs[0]?.[0];
    const output = outputs[0]?.[0];

    if (input) {
      let offset = 0;
      while (offset < input.length) {
        const count = Math.min(this.batchSize - this.frameCount, input.length - offset);
        this.frames.push(input.slice(offset, offset + count));
        this.frameCount += count;
        offset += count;

        if (this.frameCount === this.batchSize) {
          const samples = new Float32Array(this.batchSize);
          let cursor = 0;
          for (const frame of this.frames) {
            samples.set(frame, cursor);
            cursor += frame.length;
          }
          this.port.postMessage({ type: "samples", samples }, [samples.buffer]);
          this.frames = [];
          this.frameCount = 0;
        }
      }
    }

    if (output) output.fill(0);
    return true;
  }
}

registerProcessor("manan-audio-capture", MananAudioCaptureProcessor);
