#!/bin/bash
# oyunun kullandığı kitaplıkları uygulamanın içine koyar (sürümler sabit)
set -euo pipefail
cd "$(dirname "$0")"
T=$(mktemp -d)
(cd "$T" && npm pack three@0.188.0 @mediapipe/tasks-vision@1.5.0 --silent && for a in *.tgz; do mkdir "${a%.tgz}" && tar xzf "$a" -C "${a%.tgz}"; done)
U="$T/three-0.188.0/package"; M="$T/mediapipe-tasks-vision-1.5.0/package"; L=Web/lib
rm -rf "$L"; mkdir -p "$L/three" "$L/mediapipe/wasm" "$L/lisans"
cp "$U/build/three.module.js" "$U/build/three.core.js" "$L/three/"
cp "$U/LICENSE" "$L/lisans/three-MIT.txt"
cp "$M/vision_bundle.mjs" "$L/mediapipe/"
cp "$M"/wasm/vision_wasm_*internal.js "$M"/wasm/vision_wasm_*internal.wasm "$L/mediapipe/wasm/"
printf 'MediaPipe Tasks Vision 1.5.0 ve el modeli - Google - Apache License 2.0\nhttps://www.apache.org/licenses/LICENSE-2.0\n' > "$L/lisans/mediapipe-Apache-2.0.txt"
curl -fsSL -o "$L/mediapipe/el.task" https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task
du -sh "$L"; find "$L" -type f -exec ls -l {} +
