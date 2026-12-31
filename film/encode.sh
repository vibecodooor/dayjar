#!/bin/bash
# Puts the type over the frames and writes both masters: encode.sh <work dir>
set -euo pipefail
cd "$1"
video='-c:v libx264 -preset slow -crf 13 -profile:v high -pix_fmt yuv420p -colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv -movflags +faststart'
# The frames are 16 bit. Dither and a trace of grain keep the soft linen free of bands.
ffmpeg -v error -y -framerate 30 -start_number 0 -i frames/frame_%04d.png -framerate 30 -start_number 0 -i titles/title_%04d.png \
  -filter_complex "[0]scale=out_color_matrix=bt709:out_range=tv,format=yuv444p10[film];[1]scale=out_color_matrix=bt709:out_range=tv,format=yuva444p10[type];[film][type]overlay=format=yuv444p10,scale=sws_dither=ed,format=yuv420p,noise=c0s=2:c0f=t+u,setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709:range=tv" \
  -frames:v 900 -an $video Dayjar-2027-silent.mp4
ffmpeg -v error -y -i Dayjar-2027-silent.mp4 -i score-raw.wav -map 0:v -map 1:a -c:v copy -c:a aac -b:a 320k -t 30 -movflags +faststart Dayjar-2027.mp4
