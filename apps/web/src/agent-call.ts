// Provider audio stays in the agent's conversation. No provider credentials,
// tab navigation or microphone access are implied by a Remoq call request.
export type CallStatus="idle"|"sending"|"delivered"|"incoming"|"reported"|"declined"|"unconfirmed"|"ended";
export class AgentCall {
  private id="";
  private state:CallStatus="idle";
  private timer?:number;
  private abort?:AbortController;
  private readonly host:boolean;
  private readonly send:(data:object)=>void;
  private readonly update:(state:CallStatus)=>void;
  constructor(host:boolean,send:AgentCall["send"],update:AgentCall["update"]){
    this.host=host;
    this.send=send;
    this.update=update;
  }
  private set(status:CallStatus){
    this.state=status;
    this.update(status);
  }
  private signal(action:string){
    this.send({kind:"agent-call",id:this.id,action});
  }
  private finish(status:CallStatus){
    clearTimeout(this.timer);
    this.id="";
    this.abort?.abort();
    this.abort=undefined;
    this.set(status);
  }
  reset(){
    if(this.id)this.finish("ended");
  }
  toggle(){
    if(this.id){
      this.signal("end");
      this.finish("ended");
    }else if(this.host){
      this.id=crypto.randomUUID();
      this.set("sending");
      this.timer=window.setTimeout(()=>{
        this.signal("end");
        this.finish("unconfirmed");
      },10000);
      this.signal("request");
    }
  }
  respond(action:"reported"|"declined"){
    if(this.host || !this.id || this.state!=="incoming")return;
    this.signal(action);
    if(action==="declined")this.finish("declined");
    else this.set("reported");
  }
  receive(id:unknown,action:unknown){
    if(typeof id!=="string" || !/^[0-9a-f-]{36}$/.test(id))return;
    if(!this.host && action==="request" && !this.id){
      this.id=id;
      this.set("incoming");
      this.signal("delivered");
      this.abort=new AbortController();
      // A guest-side provider integration may implement this contract.
      // An expired callback cannot affect the next call or the desktop grant.
      const signal=this.abort.signal;
      window.dispatchEvent(new CustomEvent("remoq:agent-call", {detail:{
        signal,
        started:()=>{if(!signal.aborted)this.respond("reported")},
        decline:()=>{if(!signal.aborted)this.respond("declined")},
        ended:()=>{if(!signal.aborted)this.toggle()},
      }}));
      return;
    }
    if(id!==this.id)return;
    if(action==="end")return this.finish("ended");
    if(!this.host)return;
    if(action==="delivered" && this.state==="sending"){
      clearTimeout(this.timer);
      this.set("delivered");
    }else if(this.state==="delivered"){
      if(action==="reported")this.set("reported");
      if(action==="declined")this.finish("declined");
    }
  }
}
