// Only the host can ring. Both endpoints must opt in locally before audio flows.
export type VoiceState = "off" | "ringing" | "incoming" | "joining" | "talking" | "failed";
export class Voice {
  private stage: VoiceState = "off";
  private generation = 0;
  private track?: MediaStreamTrack;
  private speaker?: HTMLAudioElement;
  private line?: RTCRtpTransceiver;
  private timer?: number;
  constructor(private host: boolean, private signal: (action:string)=>void,
    private changed: (state:VoiceState)=>void) {}
  private set(state: VoiceState) {
    this.stage=state;
    this.changed(state);
  }
  receive(action:unknown, line:RTCRtpTransceiver) {
    if(action==="end") return this.stop(false);
    if(!this.host && action==="ring" && this.stage==="off") {
      this.set("incoming");
      this.timer=window.setTimeout(()=>this.stop(),45000);
    } else if(this.host && action==="accept" && this.stage==="ringing") {
      void this.join(line);
    }
  }
  toggle(line:RTCRtpTransceiver) {
    if(this.host && (this.stage==="off" || this.stage==="failed")){
      this.set("ringing");
      this.timer=window.setTimeout(()=>this.stop(),45000);
      this.signal("ring");
    } else if(!this.host && this.stage==="incoming") void this.join(line);
    else this.stop();
  }
  private async join(line:RTCRtpTransceiver) {
    const generation=++this.generation;
    this.set("joining");
    try {
      const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true},video:false});
      if(generation!==this.generation){stream.getTracks().forEach(t=>t.stop());return}
      const track=this.track=stream.getAudioTracks()[0];
      track.onended=()=>this.stop();
      this.line=line;
      const speaker=this.speaker=new Audio();
      speaker.srcObject=new MediaStream([line.receiver.track]);
      if(!this.host)this.signal("accept");
      await Promise.all([speaker.play(),line.sender.replaceTrack(track)]);
      if(generation!==this.generation)return;
      clearTimeout(this.timer);
      this.set("talking");
    }catch{
      if(generation===this.generation)this.stop(true,true);
    }
  }
  stop(notify=true,failed=false) {
    if(this.stage==="off")return;
    ++this.generation;
    clearTimeout(this.timer);
    this.track?.stop();
    this.track=undefined;
    if(this.speaker){this.speaker.pause();this.speaker.srcObject=null;this.speaker=undefined}
    void this.line?.sender.replaceTrack(null).catch(()=>{});
    this.line=undefined;
    this.set(failed?"failed":"off");
    if(notify)this.signal("end");
  }
}
