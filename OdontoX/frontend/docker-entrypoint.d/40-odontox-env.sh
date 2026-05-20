#!/bin/sh
set -eu

envsubst '${VITE_API_BASE_URL} ${VITE_GOOGLE_CLIENT_ID}' \
  < /etc/nginx/templates/env.template.js \
  > /usr/share/nginx/html/env.js
