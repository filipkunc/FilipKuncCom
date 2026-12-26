#!/usr/bin/env bash
set -euo pipefail
for addon in out/{linux,gnu}/probe.linux-x64-gnu.node; do
  sha256sum "$addon"
  readelf -V "$addon" | grep -oE 'GLIBC_[.0-9]+' | sort -Vu
  readelf -d "$addon" | grep NEEDED
  for v in 22 24; do
    image=public.ecr.aws/lambda/nodejs:$v
    podman image inspect --format '{{.Digest}}' "$image"
    podman run --pull=never --rm -i --network=none --entrypoint /bin/sh \
      "$image" -ec 'cat >/tmp/probe.node; node -e "
        const { instrument } = require(\"/tmp/probe.node\")
        const result = instrument(\"export function handler() { return 42 }\")
        import(\"data:text/javascript,\" + encodeURIComponent(result)).then(mod => {
          require(\"node:assert/strict\").deepEqual(mod.handler(), [\"hit\", 42])
          console.log(process.version, process.report.getReport().header.glibcVersionRuntime, \"passed\")
        })
      "' < "$addon"
  done
done
