// A single in-flight frame per codec. WebSocket preserves reference order;
// no B-frame buffering or offline encoder queue on the input path.
export async function canViewMotion() {
  try {
    return typeof VideoDecoder !== "undefined" &&
      !!(await VideoDecoder.isConfigSupported({codec:"vp8", optimizeForLatency:true})).supported;
  } catch { return false; }
}

const vp9Codec="vp09.00.41.08";
export async function supportsVP9(host:boolean){
  try{
    return !!(host
      ? await VideoEncoder.isConfigSupported({codec:vp9Codec,width:1440,height:810,latencyMode:"realtime",bitrate:160000,bitrateMode:"variable"})
      : await VideoDecoder.isConfigSupported({codec:vp9Codec,optimizeForLatency:true})).supported;
  }catch{return false}
}

export class MotionEncoder {
  private encoder?: VideoEncoder;
  private complete?: (data?: Uint8Array<ArrayBuffer>) => void;
  private width = 0;
  private height = 0;
  private bitrate = 0;
  private key = true;
  private disabled = false;
  private retryAt=0;
  private misses=0;
  // Keep the negotiated codec and wire format. Some platform encoders
  // accept the capability probe but reject a screen-content configuration.
  private plain=false;
  private software=false;
  private hint:"detail"|"text"|undefined;
  private skippedSince=0;
  skipped=false;

  oversize=0;
  restarts=0;
  timeouts=0;
  rejected=0;
  dropped=0;
  private recover(){
    if(this.disabled)return;
    const old=this.encoder;
    this.encoder=undefined;
    this.key=true;
    this.skippedSince=0;
    this.restarts++;
    // Try a different configuration immediately, then back off repeated
    // failures. Never charge a multi-second still for the first failed hint.
    if(this.hint==="text"){this.plain=true;this.retryAt=0}
    else if(!this.software){this.software=true;this.retryAt=0}
    else this.retryAt=performance.now()+250*2**Math.min(this.misses++,5);
    this.complete?.();
    if(old && old.state!=="closed")old.close();
  }
  reset() { this.key = true; }
  close() {
    this.disabled = true;
    if (this.encoder && this.encoder.state !== "closed") this.encoder.close();
    this.complete?.();
  }
  async encode(canvas:OffscreenCanvas, bitrate=160000, vp9=false, dense=true) {
    const before=this.restarts;
    const result=await this.attempt(canvas,bitrate,vp9,dense);
    if(this.restarts!==before && !this.retryAt && !this.disabled)
      return this.attempt(canvas,bitrate,vp9,dense);
    return result;
  }
  private async attempt(canvas:OffscreenCanvas,bitrate:number,vp9:boolean,dense:boolean) {
    this.skipped=false;
    if (this.disabled || performance.now()<this.retryAt) return;
    const {width,height}=canvas;
    try {
      if (!this.encoder || this.width!==width || this.height!==height || this.bitrate!==bitrate) {
        this.hint=dense && !this.plain ? (this.software?"text":"detail") : undefined;
        this.encoder?.close();
        this.bitrate=bitrate;
        this.width=width;
        this.height=height;
        this.key=true;
        const encoder=this.encoder=new VideoEncoder({
          error:()=>{if(this.encoder===encoder)this.recover()},
          output:chunk=>{
            if(this.encoder!==encoder)return;
            if (chunk.byteLength>41999){this.oversize++;return this.complete?.()}
            const data=new Uint8Array(chunk.byteLength+1);
            data[0]=chunk.type==="key"?2:3;
            chunk.copyTo(data.subarray(1));
            this.complete?.(data);
          },
        });
        // Select detail coding for a dense scene. Leave narrow bands at
        // the platform default and never reconfigure just for a hint.
        this.encoder.configure({codec:vp9?vp9Codec:"vp8",width,height,latencyMode:"realtime",
          bitrateMode:"variable",...(this.hint?{contentHint:this.hint}:{}),
          hardwareAcceleration:this.software?"prefer-software":"no-preference",bitrate});
      }
      const frame=new VideoFrame(canvas,{timestamp:Math.round(performance.now()*1000)});
      try {
        const result=await new Promise<Uint8Array<ArrayBuffer>|undefined>((resolve,reject)=>{
          // An encoder may drop a frame without firing an output callback.
          // Retire that encoder rather than applying delayed output to a later frame.
          const timer=setTimeout(()=>{this.timeouts++;this.recover()},this.key ? 1800 : 450);
          this.complete=data=>{
            clearTimeout(timer);
            this.complete=undefined;
            resolve(data);
          };
          try {
            const encoder=this.encoder!;
            const pending=this.complete;
            encoder.encode(frame,{keyFrame:this.key});
            // A realtime encoder can drop its only queued frame. Flush settles
            // even then. An older flush must never complete a later request.
            void encoder.flush().then(()=>{
              if(this.complete===pending){
                // The encoder intentionally dropped a delta for rate control.
                // No output means the decoder still has the correct reference.
                const now=performance.now();
                this.dropped++;
                this.skippedSince ||= now;
                this.skipped=!this.key && now-this.skippedSince<800;
                pending();
              }
            },()=>{
              if(this.complete===pending)this.recover();
            });
          }
          catch(e) {clearTimeout(timer); reject(e);}
        });
        if(result)this.misses=0;
        if(!this.skipped){
          this.skippedSince=0;
          this.key=!result;
        }
        return result;
      } finally { frame.close(); }
    } catch { this.rejected++; this.recover(); }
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
  async decode(packet:Uint8Array<ArrayBuffer>,vp9=false) {
    const key=packet[0]===2, data=packet.subarray(1);
    if(vp9){
      // Only visible profile-0 frames. Reject show-existing and hidden
      // frames: each packet must result in exactly one displayable image.
      if(data.length<3 || (data[0]&0xfe)!==(key?0x82:0x86)) throw Error("Invalid VP9 frame");
      if(key){
        if(data.length<10 || data[1]!==0x49 || data[2]!==0x83 || data[3]!==0x42)
          throw Error("Invalid VP9 key frame");
        const size=new DataView(data.buffer,data.byteOffset+4,5);
        const width=(size.getUint32(0)>>>12)&65535;
        const height=(size.getUint32(1)>>>4)&65535;
        if(width>=1440 || height>=1440)throw Error("Invalid VP9 dimensions");
      }
    }else if (data.length<3 || key!==((data[0]&1)===0)) throw Error("Invalid VP8 frame");
    if(key && !vp9) {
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
      this.decoder.configure({codec:vp9?vp9Codec:"vp8",optimizeForLatency:true});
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
