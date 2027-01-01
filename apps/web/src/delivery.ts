// Only in memory, owned by the approved session (not the keyboard widget).
type Entry = { seq:number; event:object; count:number; sealed?:boolean; typed?:string };
export class Delivery {
  private entries:Entry[]=[];
  private last=0;
  private sent=0;
  private acknowledged=0;
  private total=0;
  private accepted=0;
  private timer?:ReturnType<typeof setTimeout>;
  private deadline?:ReturnType<typeof setTimeout>;
  private online=false;
  private next=0;
  private readonly write:(seq:number,event:object)=>void;
  private readonly notify:(message:string,busy:boolean)=>void;
  private readonly fail:(message:string)=>void;
  constructor(write:Delivery["write"],notify:Delivery["notify"],fail:Delivery["fail"]){
    this.write=write;
    this.notify=notify;
    this.fail=fail;
  }
  get busy(){return this.total>this.accepted}
  private progress() {
    const count = this.accepted+" / "+this.total;
    const notice = this.busy ? "Sending "+count+" characters…" :
      "Host input adapter received "+count+" characters. Check the text in the app.";
    this.notify(this.total ? notice : "",this.busy);
  }
  text(value:string){
    value=value.replace(/\r\n/g,"\n");
    const chars=Array.from(value);
    if(this.busy || !this.online || !chars.length || chars.length>32768 ||
        /[\x00-\x08\x0b-\x1f\x7f-\x9f]|[\ud800-\udfff]/u.test(value))return false;
    this.total=chars.length;
    this.accepted=0;
    for(let i=0;i<chars.length;i+=32){
      const part=chars.slice(i,i+32);
      this.entries.push({seq:++this.last,event:{op:'text',text:part.join(''),offset:i},count:part.length});
    }
    this.progress();
    this.pump();
    return true;
  }
  key(event:object){
    // Only combine complete printable taps still waiting for transmission.
    // Never mutate a sent sequence, even when replaying it after recovery.
    const up=event as {op?:string;down?:boolean;key?:string;mods?:number};
    const tail=this.entries.at(-1);
    const press=tail?.event as (typeof up & {glyph?:string})|undefined;
    if(tail && !tail.sealed && up.op==="key" && up.down===false && up.mods===0 &&
       press?.op==="key" && press.down===true && press.mods===0 && press.key===up.key &&
       press.glyph && /^[^\p{Cc}\p{Cs}]$/u.test(press.glyph)){
      const previous=this.entries.at(-2);
      if(previous?.typed && !previous.sealed && Array.from(previous.typed).length<32){
        previous.typed+=press.glyph;
        previous.event={op:"text",text:previous.typed};
        this.entries.pop();
        this.last--;
      }else{
        tail.typed=press.glyph;
        tail.event={op:"text",text:tail.typed};
      }
      this.pump();
      return;
    }
    if(this.entries.length>=2048)return this.fail('Keyboard queue full. Input stopped.');
    this.entries.push({seq:++this.last,event,count:0});
    this.pump();
  }
  private pump(){
    if(!this.online || this.timer || this.sent===this.last || this.sent-this.acknowledged>=12)return;
    const wait=this.next-performance.now();
    if(wait>0){
      this.timer=setTimeout(()=>{this.timer=undefined;this.pump()},Math.ceil(wait));
      return;
    }
    const entry=this.entries[this.sent-this.acknowledged];
    this.next=performance.now()+10;
    entry.sealed=true;
    this.sent=entry.seq;
    this.deadline??=setTimeout(()=>this.fail('Host did not confirm keyboard input.'),15000);
    this.write(entry.seq,entry.event);
    this.pump();
  }
  ack(seq:number){
    if(!Number.isSafeInteger(seq)||seq>this.sent||seq<0)return this.fail('Invalid keyboard receipt.');
    if(seq<=this.acknowledged)return;
    while(this.acknowledged<seq){
      this.accepted+=this.entries.shift()!.count;
      this.acknowledged++;
    }
    clearTimeout(this.deadline);
    this.deadline=this.online && this.sent>seq?setTimeout(()=>this.fail('Keyboard confirmation timed out.'),15000):undefined;
    if(this.total)this.progress();
    this.pump();
  }
  suspend(){
    this.online=false;
    clearTimeout(this.timer);this.timer=undefined;
    clearTimeout(this.deadline);this.deadline=undefined;
  }
  resume(seq:number,paused:boolean){
    this.suspend();
    if(!Number.isSafeInteger(seq)||seq<this.acknowledged||seq>this.sent)return this.fail('Keyboard receipt mismatch.');
    this.ack(seq);
    if(paused){
      if(this.entries.length)this.notify('Paused. '+this.failure(),false);
      this.entries=[]; this.sent=this.last=seq; this.total=this.accepted=0;
      return;
    }
    this.sent=seq;
    this.online=true;
    this.pump();
  }
  failure(){
    if(!this.entries.length)return '';
    if(!this.busy)return 'Keyboard events '+(this.acknowledged+1)+'–'+this.last+' unconfirmed. Check the host before retrying.';
    return 'Characters '+(this.accepted+1)+'–'+this.total+' unconfirmed. Check the host before retrying.';
  }
  close(){this.suspend();this.entries=[];this.total=this.accepted=0}
}
