// Local composer fixture. No real accounts, speech service or provider traffic.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const path = require("node:path");
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME || "/usr/bin/chromium",
  });
  try {
    const page = await browser.newPage();
    await page.setContent(
      '<form><textarea></textarea><button aria-label="Send" type=button onclick="window.sent++">Send</button></form>',
    );
    await page.evaluate(() => {
      window.sent = 0;
      window.SpeechRecognition = class {
        start() {
          this.onresult({
            results: [[{ transcript: "one" }], [{ transcript: "two" }]],
          });
        }
        stop() {
          this.onend();
        }
      };
      const attach = Element.prototype.attachShadow;
      Element.prototype.attachShadow = function (options) {
        window.ui = attach.call(this, options);
        return window.ui;
      };
    });
    await page.addScriptTag({
      path: path.resolve(__dirname, "../../voice/voice.js"),
    });
    const click = (s) =>
      page.evaluate((s) => window.ui.querySelector(s).click(), s);
    await page.evaluate(()=>document.querySelector("form").insertAdjacentHTML("afterend",
      '<button aria-label="Start voice mode" onclick="window.calls=(window.calls||0)+1">Voice</button>'));
    page.once("dialog",d=>d.accept());
    await page.evaluate(()=>window.remoqVoiceAction(true));
    assert.equal(await page.evaluate(()=>window.calls),1);
    await page.evaluate(()=>document.body.append(document.querySelector('[aria-label="Start voice mode"]').cloneNode(true)));
    await page.evaluate(()=>window.remoqVoiceAction(true));
    assert.equal(await page.evaluate(()=>window.calls),1);
    await page.evaluate(()=>location.hash="other-chat");
    assert.equal(await page.evaluate(()=>window.remoqVoiceAction(true)),false);
    await page.evaluate(()=>history.replaceState(null,"",location.href.split("#")[0]));
    await click(".mic");
    await click(".mic");
    assert.equal(
      await page.evaluate(() => window.ui.querySelector("textarea").value),
      "one two",
    );
    const box = page.locator("textarea");
    await box.fill("existing");
    await click(".send");
    assert.equal(await box.inputValue(), "existing");
    await box.fill("");
    page.once("dialog", (d) => d.dismiss());
    await click(".send");
    await page.waitForTimeout(750);
    assert.equal(await page.evaluate(() => window.sent), 0);
    assert.equal(await box.inputValue(), "one two");
    page.once("dialog", (d) => d.accept());
    await click(".send");
    await page.waitForFunction(() => window.sent === 1);
    await click(".send");
    await page.waitForTimeout(600);
    assert.equal(await page.evaluate(() => window.sent), 1);
    console.log(
      "Voice draft, preservation, cancel, confirmed send and duplicate suppression passed",
    );
  } finally {
    await browser.close();
  }
})();
