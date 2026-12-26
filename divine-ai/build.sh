#!/bin/bash
# Compila e assina o APK. Uso: KEYSTORE=/caminho/chave.jks KEYPASS=senha ./build.sh saida.apk
# Ubuntu: apt-get install aapt apksigner zipalign dalvik-exchange android-sdk-platform-23
set -euo pipefail
OUT=$(realpath -m "${1:?informe o apk de saída}"); cd "$(dirname "$0")/app"
J=/usr/lib/android-sdk/platforms/android-23/android.jar
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT; mkdir "$T/obj"
javac --release 8 -Xlint:-options -cp "$J" -d "$T/obj" java/com/divine/ai/*.java
dalvik-exchange --dex --output="$T/classes.dex" "$T/obj"
aapt package -f -M AndroidManifest.xml -I "$J" -S res -A assets -F "$T/u.apk"
(cd "$T" && aapt add u.apk classes.dex >/dev/null)
zipalign -f 4 "$T/u.apk" "$T/a.apk"
apksigner sign --ks "$KEYSTORE" --ks-pass "env:KEYPASS" --out "$OUT" "$T/a.apk"
rm -f "$OUT.idsig"; apksigner verify --verbose "$OUT" | grep -E 'Verifies|scheme'
