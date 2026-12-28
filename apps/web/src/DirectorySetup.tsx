import React, {useState} from "react";
import {directoryKey, service, trustedEndpoint} from "./registry";

export default function DirectorySetup() {
  const [address, setAddress] = useState("");
  const [error, setError] = useState("");
  return <div>
    <small>Remoq Direct · Self-hosted</small>
    <h2>Choose your directory</h2>
    <form style={{maxWidth:580}} onSubmit={event => {
      event.preventDefault();
      try {
        const origin = trustedEndpoint(address);
        localStorage.setItem(directoryKey, origin);
        location.reload();
      } catch {
        setError("Use a trusted HTTPS origin without a path or credentials. Check that local storage is available.");
      }
    }}>
      <p>Use the HTTPS address of your own Remoq Direct server. Both participants must use the same directory. This server assigns your ID and introduces you to callers.</p>
      {service && <p>Current directory · {service.replace(/^wss:/,"https:")}</p>}
      <label>Directory address
        <input type="url" required placeholder="https://connect.example.org" autoComplete="off" value={address}
          onChange={e=>setAddress(e.target.value)} />
      </label>
      <label className="permission"><input type="checkbox" required />I trust this directory to identify devices and route requests.</label>
      {error && <p role="alert">{error}</p>}
      <button className="cta">Save and connect</button>
      <button type="button" onClick={()=>location.reload()}>Cancel</button>
      {service && <button type="button" onClick={()=>{localStorage.removeItem(directoryKey);location.reload()}}>Use public ID</button>}
      <p>Changing directories switches your device ID and recent connections. Each grant still requires approval.</p>
    </form>
  </div>;
}
