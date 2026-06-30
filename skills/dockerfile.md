When writing a Dockerfile:

1. Start from a minimal, pinned base image
2. Use multi-stage builds to keep the final image small
3. Order layers so dependencies are cached before app code
4. Copy only what's needed; use a .dockerignore
5. Run as a non-root user
6. Never bake secrets into layers; pass them at runtime
7. Set an explicit, non-shell ENTRYPOINT/CMD and a healthcheck
