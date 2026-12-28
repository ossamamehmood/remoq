// Run on a disposable Linux display with the packaged Electron app.
const { _electron } = require("playwright");
const assert = require("node:assert/strict");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const dir = path.resolve(process.argv[2] || "../native/dist/Remoq-linux-x64");
(async () => {
  const app = await _electron.launch({
    executablePath: path.join(dir, "Remoq"),
    args: ["--host-resolver-rules=MAP * ~NOTFOUND"],
    env: {
      ...process.env,
      HOME: fs.mkdtempSync(
        path.join(require("node:os").tmpdir(), "local-mcp-"),
      ),
    },
  });
  try {
    const page = await app.firstWindow();
    page.setDefaultTimeout(12000);
    await page.getByText("Connect a local AI agent").click();
    const field = page.getByLabel("Local agent configuration");
    const toml = await field.inputValue();
    const command = path.join(dir, "resources", "remoq");
    assert.equal(
      toml,
      "[mcp_servers.remoq]\ncommand = " +
        JSON.stringify(command) +
        '\nargs = ["agent", "mcp"]',
    );
    await page.getByLabel("Local client").selectOption("json");
    const config = JSON.parse(await field.inputValue()).mcpServers.remoq;
    assert.deepEqual(config, { command, args: ["agent", "mcp"] });
    const input =
      ["initialize", "tools/list", "tools/call"]
        .map((method, id) =>
          JSON.stringify({
            jsonrpc: "2.0",
            method,
            id,
            params: id === 2 ? { name: "remoq_screenshot" } : {},
          }),
        )
        .join("\n") + "\n";
    const [hello, list, blocked] = execFileSync(config.command, config.args, {
      input,
      encoding: "utf8",
      timeout: 5000,
    })
      .trim()
      .split("\n")
      .map(JSON.parse);
    assert.equal(hello.result.serverInfo.name, "remoq-mcp");
    assert.ok(list.result.tools.some((t) => t.name === "remoq_connect"));
    assert.equal(blocked.result.isError, true);
    assert.match(blocked.result.content[0].text, /approval first/);
    console.log(
      "Offline panel, both configs, packaged MCP startup and consent gate passed",
    );
  } finally {
    await app.close();
  }
})();
