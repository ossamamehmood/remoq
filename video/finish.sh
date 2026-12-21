set -eu
dest=../apps/web/public/film
python3 score.py
python3 narration.py
ffmpeg -y -v error -i out/score.wav -i out/narration.wav \
  -filter_complex "[0:a]volume=0.34[m];[1:a]asplit=2[side][vo];[m][side]sidechaincompress=threshold=0.03:ratio=4:attack=15:release=400[bed];[bed][vo]amix=inputs=2:normalize=0,loudnorm=I=-16:TP=-1.5:LRA=8" \
  -ar 48000 -c:a aac -b:a 160k out/mix.m4a
ffmpeg -y -v error -i out/silent.mp4 -i out/mix.m4a -c:v libx264 -preset fast -threads 4 -crf 26 -maxrate 2350k -bufsize 3200k -c:a copy -movflags +faststart "$dest/remoq-launch.mp4"
ffmpeg -y -v error -ss 2 -i out/silent.mp4 -frames:v 1 "$dest/poster.png"
ffmpeg -y -v error -i out/silent.mp4 -vf 'fps=4,scale=640:-2' -loop 0 -quality 65 -c:v libwebp_anim "$dest/highlight.webp"
