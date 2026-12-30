// A single in-flight frame per codec. WebSocket preserves reference order;
// no B-frame buffering or offline encoder queue on the input path.
export async function canViewMotion() {
  try {
    return typeof VideoDecoder !== "undefined" &&
      !!(await VideoDecoder.isConfigSupported({codec:"vp8", optimizeForLatency:true})).supported;
  } catch { return false; }
}

export class MotionEncoder {
  private encoder?: VideoEncoder;
  private complete?: (data?: Uint8Array<ArrayBuffer>) => void;
  private width = 0;
  private height = 0;
  private bitrate = 0;
  private key = true;
  private disabled = false;

  reset() { this.key = true; }
  close() {
    this.disabled = true;
    if (this.encoder && this.encoder.state !== "closed") this.encoder.close();
    this.complete?.();
  }
  async encode(canvas:OffscreenCanvas, bitrate=160000) {
    if (this.disabled) return;
    const {width,height}=canvas;
    try {
      if (!this.encoder || this.width!==width || this.height!==height || this.bitrate!==bitrate) {
        this.encoder?.close();
        this.bitrate=bitrate;
        this.width=width;
        this.height=height;
        this.key=true;
        this.encoder=new VideoEncoder({
          error:()=>this.close(),
          output:chunk=>{
            if (chunk.byteLength>41999) return this.complete?.();
            const data=new Uint8Array(chunk.byteLength+1);
            data[0]=chunk.type==="key"?2:3;
            chunk.copyTo(data.subarray(1));
            this.complete?.(data);
          },
        });
        this.encoder.configure({codec:"vp8",width,height,latencyMode:"realtime",
          bitrateMode:"variable",bitrate});
      }
      const frame=new VideoFrame(canvas,{timestamp:Math.round(performance.now()*1000)});
      try {
        const result=await new Promise<Uint8Array<ArrayBuffer>|undefined>((resolve,reject)=>{
          // An encoder may drop a frame without firing an output callback.
          // Retire that encoder rather than applying delayed output to a later frame.
          const timer=setTimeout(()=>this.close(),350);
          this.complete=data=>{
            clearTimeout(timer);
            this.complete=undefined;
            resolve(data);
          };
          try { this.encoder!.encode(frame,{keyFrame:this.key}); }
          catch(e) {clearTimeout(timer); reject(e);}
        });
        this.key=!result;
        return result;
      } finally { frame.close(); }
    } catch { this.close(); }
  }
}

export class MotionDecoder {
  private decoder?:VideoDecoder;
  private reject?: (reason: Error)=>void;
  private resolve?: (frame:VideoFrame)=>void;
  close() {
    if(this.decoder && this.decoder.state!=="closed") this.decoder.close();
    this.reject?.(new Error("Motion decoder stopped"));
  }
  async decode(packet:Uint8Array<ArrayBuffer>) {
    const key=packet[0]===2, data=packet.subarray(1);
    if (data.length<3 || key!==((data[0]&1)===0)) throw Error("Invalid VP8 frame");
    if(key) {
      const view=new DataView(data.buffer,data.byteOffset,data.byteLength);
      if(data.length<10 || data[3]!==157 || data[4]!==1 || data[5]!==42 ||
         view.getUint16(6,true)>1440 || view.getUint16(8,true)>1440)
        throw Error("Invalid VP8 key frame");
    }
    if(!this.decoder) {
      if (!key) throw Error("Missing VP8 reference");
      this.decoder=new VideoDecoder({
        output:frame=>{if(this.resolve)this.resolve(frame);else frame.close();},
        error:e=>this.reject?.(e),
      });
      this.decoder.configure({codec:"vp8",optimizeForLatency:true});
    }
    const timer=setTimeout(()=>this.close(),1500);
    try {
      return await new Promise<VideoFrame>((resolve,reject)=>{
        this.resolve=resolve;
        this.reject=reject;
        this.decoder!.decode(new EncodedVideoChunk({type:key?"key":"delta",
          timestamp:Math.round(performance.now()*1000),data}));
      });
    } finally {
      clearTimeout(timer);
      this.resolve=this.reject=undefined;
    }
  }
}
