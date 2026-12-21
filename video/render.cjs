const { bundle } = require("@remotion/bundler"),
  { selectComposition, renderMedia } = require("@remotion/renderer");
(async () => {
  const serveUrl = await bundle({ entryPoint: require.resolve("./Film.jsx") });
  const opts = {
    serveUrl,
    browserExecutable: process.env.CHROME || "/usr/bin/chromium",
    chromiumOptions: { disableWebSecurity: false },
  };
  const composition = await selectComposition({ ...opts, id: "Launch" });
  await renderMedia({
    ...opts,
    composition,
    codec: "h264",
    crf: 20,
    outputLocation: "out/silent.mp4",
    concurrency: 3,
    onProgress: ({ renderedFrames }) => {
      if (renderedFrames % 100 === 0) console.log(renderedFrames);
    },
  });
})();
