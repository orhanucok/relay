When adding error handling:

1. Catch only errors you can act on; let the rest propagate
2. Throw or return specific, typed errors — not generic strings
3. Include enough context to debug (what failed, with what input)
4. Never swallow an error silently
5. Clean up resources (files, connections) in finally/defer
6. Distinguish retryable failures from permanent ones
7. Never leak secrets or raw internals in error messages
