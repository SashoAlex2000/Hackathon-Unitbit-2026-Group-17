# Frontend image: Node 22 + the npm packages pinned in package-lock.json + the app code.
# It runs the Vite dev server: we deliver development mode, with no production build.
# slim (Debian) rather than alpine, so the prebuilt native parts of Vite and its tools install cleanly.
FROM node:22-slim

WORKDIR /app

# 1) Dependencies first. Docker caches this layer, so `npm ci` only re-runs when
#    package.json or package-lock.json change, not on every code change.
#    npm ci installs exactly the versions in package-lock.json, and fails if the
#    lock file doesn't match package.json.
COPY package.json package-lock.json ./
RUN npm ci --no-fund --no-audit

# 2) Then the app code (.dockerignore keeps node_modules/ and dist/ out).
COPY . .

EXPOSE 5173

# --host 0.0.0.0: listen on all network interfaces inside the container.
# The default (localhost only) can't be reached from outside the container.
CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0"]
