#!/usr/bin/env bash
# Rollback API to previous image tag.
# Usage: PREVIOUS_TAG=sha256:abc ./scripts/rollback-api.sh
set -euo pipefail
TAG="${PREVIOUS_TAG:?Set PREVIOUS_TAG to the prior image digest or tag}"
echo "Rolling back API to $TAG"
docker tag "mekelle-api:$TAG" mekelle-api:rollback || true
docker compose stop api
# Shell override — compose file build context replaced by prebuilt image when IMAGE_API set
export IMAGE_API="mekelle-api:$TAG"
docker compose up -d --no-deps api
for i in $(seq 1 30); do
  if curl -sf http://localhost:4000/health/ready; then
    echo "ROLLBACK_OK"
    exit 0
  fi
  sleep 2
done
echo "ROLLBACK_FAILED readiness never became ready"
exit 1
