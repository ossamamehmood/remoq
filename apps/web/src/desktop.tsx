import {prepareRoutes} from "./registry";
import React from "react";
import { createRoot } from "react-dom/client";
import Connect from "./Connect";
import "./index.css";

async function launch() {
  await prepareRoutes();
  if (
    ["local", "reviewed"].includes(document.documentElement.dataset.panel ?? "")
  ) {
    createRoot(document.getElementById("root")!).render(<Connect />);
    return;
  }
  const key = location.hash.slice(1);
  history.replaceState(null, "", "/");
  if (!/^[a-f0-9]{48}$/.test(key)) throw Error();
  const res = await fetch("/claim", {
    method: "POST",
    headers: { "X-Remoq-Launch": key },
    cache: "no-store",
  });
  if (!res.ok) throw Error();
  const launch = await res.json();
  if (
    typeof launch.host !== "boolean" ||
    !["Human", "AI Agent"].includes(launch.role) ||
    !/^[0-9a-f]{20}$/.test(launch.id) ||
    !/^[0-9a-f]{32}$/.test(launch.secret)
  )
    throw Error();
  createRoot(document.getElementById("root")!).render(
    <Connect launch={launch} />,
  );
}
void launch().catch(() => {
  document.getElementById("root")!.textContent =
    "This launch expired. Return to Remoq and try again.";
});
