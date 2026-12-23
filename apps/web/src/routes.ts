// Local, bounded, opt-in export. Never serialize WebRTC reports, SDP, names,
// signaling messages, candidate addresses, IDs, or TURN credentials.
export class RouteTrace {
  private lines: string[] = [];
  private start = performance.now();
  private sequence = 0;
  note(message: string) {
    if (this.lines.length === 96) this.lines.shift();
    this.lines.push(Math.round(performance.now() - this.start) + "ms " + message);
  }
  report() {
    return this.lines.join("\n");
  }
  watch(pc: RTCPeerConnection, stage: "pair" | "media") {
    const label = stage + "-" + ++this.sequence;
    const log = (value: string) => this.note(label + " " + value);
    const types = new Set<string>();
    const record = (type: string | null) => {
      if (type && ["host", "srflx", "prflx", "relay"].includes(type) && !types.has(type)) {
        types.add(type);
        log("candidate " + type);
      }
    };
    log("ICE " + pc.iceConnectionState);
    pc.addEventListener("icecandidate", e => record(e.candidate?.type ?? null));
    pc.addEventListener("icecandidateerror", e => log("ICE server error " + e.errorCode));
    pc.addEventListener("icegatheringstatechange", () => {
      if (pc.iceGatheringState === "complete") {
        for (const match of (pc.localDescription?.sdp ?? "").matchAll(/ typ (host|srflx|prflx|relay)\b/g))
          record(match[1]);
        log("gathered " + ([...types].join(", ") || "none"));
      }
    });
    let selected = "";
    const inspect = async () => {
      try {
        const stats = await pc.getStats();
        stats.forEach(value => {
          const pair = value.type === "transport" ? stats.get(value.selectedCandidatePairId) :
            value.type === "candidate-pair" && value.nominated && value.state === "succeeded" ? value : null;
          if (!pair) return;
          const describe = (id: string) => {
            const c = stats.get(id);
            const type = ["host","srflx","prflx","relay"].includes(c?.candidateType) ? c.candidateType : "?";
            return type + "/" + (["udp","tcp"].includes(c?.protocol) ? c.protocol : "?");
          };
          const text = describe(pair.localCandidateId) + " -> " + describe(pair.remoteCandidateId);
          if (text !== selected) log("selected local -> remote " + (selected = text));
        });
      } catch { /* stats may disappear when the connection closes */ }
    };
    pc.addEventListener("iceconnectionstatechange", () => {
      log("ICE " + pc.iceConnectionState);
      if (["connected","completed"].includes(pc.iceConnectionState)) void inspect();
    });
    pc.addEventListener("connectionstatechange", () => {
      log("connection " + pc.connectionState);
      if (pc.connectionState === "connected") void inspect();
    });
  }
}
