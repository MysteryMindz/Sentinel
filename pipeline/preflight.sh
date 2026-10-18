#!/usr/bin/env bash
# Read-only prerequisite checks. Does not install drivers or download scripts.
set -u
failed=0
check() { if "$@"; then return 0; else failed=1; return 0; fi; }
printf 'Sentinel Track A preflight — run on deployment Linux host\n'
if [ "$(uname -s)" != Linux ]; then printf 'FAIL: PipeGen Track A requires Linux GPU/Jetson per brief\n'; failed=1; fi
printf 'Architecture: '; uname -m
if command -v pipegen >/dev/null 2>&1; then
  version=$(pipegen --version 2>&1)
  printf 'PipeGen: %s\n' "$version"
  if ! printf '%s' "$version" | grep -Eq '(^|[^0-9])0\.5\.1([^0-9]|$)'; then printf 'FAIL: expected PipeGen 0.5.1\n'; failed=1; fi
else printf 'FAIL: pipegen executable absent; install official portal package\n'; failed=1; fi
if [ -f /etc/nv_tegra_release ]; then
  printf 'Jetson L4T: '; cat /etc/nv_tegra_release
  if command -v dpkg-query >/dev/null 2>&1; then dpkg-query -W nvidia-jetpack 2>/dev/null || printf 'Verify JetPack 6 in installed SDK records\n'; fi
  printf 'Verify installed JetPack 6 and compatible DeepStream/TensorRT versions; L4T alone is insufficient.\n'
else
  if command -v nvidia-smi >/dev/null 2>&1; then check nvidia-smi; else printf 'FAIL: nvidia-smi absent on dGPU host\n'; failed=1; fi
fi
printf 'Desktop session: %s DISPLAY=%s\n' "${XDG_SESSION_TYPE:-unknown}" "${DISPLAY:-unset}"
if [ "${XDG_SESSION_TYPE:-}" != x11 ] || [ -z "${DISPLAY:-}" ]; then printf 'FAIL: use an X11 desktop session per brief\n'; failed=1; fi
if command -v gst-inspect-1.0 >/dev/null 2>&1; then
  check gst-inspect-1.0 nvinfer
  check gst-inspect-1.0 nvtracker
else printf 'FAIL: GStreamer tools absent; verify portal DeepStream prerequisites\n'; failed=1; fi
check python3 --version
exit "$failed"
