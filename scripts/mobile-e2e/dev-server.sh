#!/bin/zsh
# Web dev server on 3010 for the end-to-end scripts and the Pixel, wired to fake_services.py.
#   scripts/mobile-e2e/dev-server.sh <scratch data dir>
# Run fake_services.py first. Uses the test password test-pass-123.
set -e
DATA=${1:?scratch data dir}
mkdir -p $DATA
cd ${0:A:h}/../../apps/web
export PATH=$HOME/.bun/bin:$PATH
export APP_PASSWORD=test-pass-123 DATA_DIR=$DATA
export JOBSPY_SERVICE_URL=http://127.0.0.1:8085 PLAYWRIGHT_SERVICE_URL=http://127.0.0.1:8084
export ARBEITSAGENTUR_URL=http://127.0.0.1:8086/ba ARBEITNOW_URL=http://127.0.0.1:8086/arbeitnow HIMALAYAS_URL=http://127.0.0.1:8086/himalayas
export ATS_FEED_BASE_URL=http://127.0.0.1:8086/ats
exec bun --bun vite dev --port 3010 --host 127.0.0.1
