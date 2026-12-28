// Only the fragment contains the invitation. Do not store it or send it to discovery.
export type AgentInvite = { id: string; key: string; until: number };
const lifetime = 300_000;
export function issue(id: string): AgentInvite {
  if (!/^[0-9]{9}$/.test(id)) throw Error("Invalid device ID");
  const key = Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
  return { id, key, until: Date.now() + lifetime };
}
export function inviteURL(v: AgentInvite) {
  return (
    "https://remoq.vercel.app/#invite/" + v.id + "/" + v.until + "/" + v.key
  );
}
export function parse(hash: string): AgentInvite | undefined {
  const match = /^#invite\/([0-9]{9})\/([0-9]{13})\/([a-f0-9]{64})$/.exec(hash);
  if (!match || Number(match[2]) <= Date.now()) return;
  return { id: match[1], until: Number(match[2]), key: match[3] };
}
