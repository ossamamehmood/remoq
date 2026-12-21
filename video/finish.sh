set -eu
dest=../apps/web/public/film
python3 score.py
ffmpeg -y -v error -i out/silent.mp4 -i out/score.wav -c:v libx264 -preset fast -threads 4 -crf 26 -maxrate 2350k -bufsize 3200k -c:a aac -af loudnorm=I=-14:TP=-1.5:LRA=9 -ar 48000 -b:a 128k -movflags +faststart "$dest/remoq-launch.mp4"
ffmpeg -y -v error -ss 2 -i out/silent.mp4 -frames:v 1 "$dest/poster.png"
ffmpeg -y -v error -i out/silent.mp4 -vf 'fps=4,scale=640:-2' -loop 0 -quality 65 -c:v libwebp_anim "$dest/highlight.webp"
