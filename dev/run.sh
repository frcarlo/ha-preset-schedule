#!/usr/bin/env bash
# Start a local Home Assistant on http://localhost:8124 with the integration
# and fake thermostats. Logging in is bypassed for 127.0.0.1.
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p dev/config/custom_components
cp dev/configuration.yaml dev/config/configuration.yaml
ln -sfn "$PWD/custom_components/preset_schedule" dev/config/custom_components/preset_schedule
ln -sfn "$PWD/dev/fake_vtherm" dev/config/custom_components/fake_vtherm
exec .venv/bin/hass -c dev/config "$@"
