let paused = false;
window.remoq.status((s) => {
  paused = s.paused;
  document.querySelector("#identity").textContent =
    (s.role
      ? (s.recovering ? "Reconnecting" : s.paused ? "Paused" : s.control ? "Control" : "Viewing") + " · "
      : "") + s.name;
  const button = document.querySelector("#pause");
  if (button) button.disabled = s.recovering && paused;
  document.querySelector("#message").disabled = s.recovering;
  if (button) button.textContent = paused ? "Resume" : "Pause";
});
document.addEventListener("click", (e) => {
  if (e.isTrusted && e.target.tagName === "BUTTON")
    window.remoq.command(
      e.target.id === "pause" && paused ? "resume" : e.target.id,
    );
});
