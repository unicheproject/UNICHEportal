#!/usr/bin/env bash
# Runs on the production VM. The workflow uploads this file next to the Compose file and runs it
# over SSH:
#
#   deploy.sh <image-ref> <deploy-dir>
#
# Standard input may carry one line, "<registry-user> <registry-token>", used only to pull the
# image when the GHCR package is private. Nothing from it is stored on the VM.
set -Eeuo pipefail

image_ref=${1:?immutable image reference is required}
deploy_dir=${2:?deployment directory is required}

if [[ ! $image_ref =~ ^ghcr\.io/[a-z0-9._/-]+@sha256:[0-9a-f]{64}$ ]]; then
  echo "Deployment stopped: '$image_ref' is not a GHCR image pinned by digest." >&2
  exit 1
fi

registry_user=""
registry_token=""
if [[ ! -t 0 ]]; then
  IFS=' ' read -r registry_user registry_token || true
fi

cd "$deploy_dir"

if [[ ! -f .env ]]; then
  echo "Deployment stopped: $deploy_dir/.env does not exist." >&2
  exit 1
fi

if [[ -n $(find .env -maxdepth 0 -perm /077 -print -quit) ]]; then
  echo "Deployment stopped: $deploy_dir/.env must not be accessible by group or others (use chmod 600)." >&2
  exit 1
fi

if [[ ! -f compose.prod.yml.new ]]; then
  echo "Deployment stopped: uploaded Compose file is missing." >&2
  exit 1
fi

# The image of the last successful deployment, kept on the VM so a rollback needs no pull.
previous_ref=""
if [[ -f .image.env ]]; then
  previous_ref=$(sed -n 's/^APP_IMAGE=//p' .image.env)
fi

printf 'APP_IMAGE=%s\n' "$image_ref" > .image.env.new
chmod 600 .image.env.new

# Registry credentials go to a throwaway Docker config that is removed when the script ends.
docker_config=""
cleanup() {
  if [[ -n $docker_config ]]; then rm -rf "$docker_config"; fi
}
trap cleanup EXIT

if [[ -n $registry_token ]]; then
  docker_config=$(mktemp -d)
  printf '%s' "$registry_token" \
    | docker --config "$docker_config" login ghcr.io --username "$registry_user" --password-stdin >/dev/null 2>&1
  docker --config "$docker_config" pull --quiet "$image_ref"
else
  docker pull --quiet "$image_ref"
fi

# Validate the uploaded file before replacing the last known Compose definition.
docker compose --env-file .env --env-file .image.env.new -f compose.prod.yml.new config --quiet
mv compose.prod.yml.new compose.prod.yml

compose=(docker compose --env-file .env --env-file .image.env.new -f compose.prod.yml)

on_error() {
  echo "Deployment failed. Container status on the VM:" >&2
  "${compose[@]}" ps --all >&2 || true
  echo "Read the logs on the VM with: docker compose --env-file .env --env-file .image.env.new -f compose.prod.yml logs" >&2
  if [[ -n $previous_ref ]]; then
    echo "The last successful image is still recorded in $deploy_dir/.image.env ($previous_ref)." >&2
  fi
}
trap on_error ERR

# --wait returns when every service reports healthy and fails when one does not in time.
"${compose[@]}" up -d --wait --wait-timeout 360 </dev/null

mv .image.env.new .image.env
trap - ERR
echo "Deployment health check passed: $image_ref"

# Keep the running image and the one before it; remove older ones of this repository.
repository=${image_ref%@*}
docker image ls --digests --format '{{.Repository}}@{{.Digest}}' "$repository" 2>/dev/null \
  | while IFS= read -r old_ref; do
      if [[ $old_ref == "$image_ref" || $old_ref == "$previous_ref" || $old_ref != "$repository"@sha256:* ]]; then
        continue
      fi
      docker image rm "$old_ref" >/dev/null 2>&1 || true
    done
