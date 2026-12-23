set -eo pipefail
if [ "$VERCEL_ENV" != "preview" ]; then exit 1; fi
npx tsc --noEmit --skipLibCheck --jsx react-jsx --esModuleInterop --target es2022 --moduleResolution bundler --module esnext src/main.tsx
npm run build:desktop
VITE_SIGNAL_HOST=127.0.0.1 VITE_SIGNAL_PORT=9012 npm run build
npm install --prefix /tmp/test-browser --no-audit --no-fund @sparticuz/chromium@143.0.4 --ignore-scripts
CHROME=$(cd /tmp/test-browser && AWS_EXECUTION_ENV=AWS_Lambda_nodejs22.x node -e 'import("@sparticuz/chromium").then(async m=>console.log(await m.default.executablePath()))')
export CHROME
export LD_LIBRARY_PATH=/tmp/al2023/lib:$LD_LIBRARY_PATH
ldd "$CHROME" | grep 'not found' || true
node_modules/.bin/peerjs --port 9012 --host 127.0.0.1 >/tmp/peer.log 2>&1 &
npm run preview -- --host 127.0.0.1 --port 5178 &
sleep 3
node tests/pair.cjs
if [ -d ../voice ]; then node tests/voice.cjs; fi
npm run build