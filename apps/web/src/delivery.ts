// Only in memory, owned by the approved session (not the keyboard widget).
type Entry = { seq:number; event:object; count:number };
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
    this.notify(this.total ? 'Host accepted '+this.accepted+' / '+this.total+' characters.' : '',this.busy);
  }
  text(value:string){
    const chars=Array.from(value);
    if(this.busy || !this.online || !chars.length || chars.length>32768 ||
        /[\x00-\x08\x0b-\x1f\x7f-\x9f]|[\ud800-\udfff]/u.test(value))return false;
    this.total=chars.length;
    this.accepted=0;
    for(let i=0;i<chars.length;i+=32){
      const part=chars.slice(i,i+32);
      this.entries.push({seq:++this.last,event:{op:'text',text:part.join('')},count:part.length});
    }
    this.progress();
    this.pump();
    return true;
  }
  key(event:object){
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
