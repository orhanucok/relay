When integrating with an API:

1. Create a types file for request/response shapes
2. Create a client module with typed methods
3. Handle HTTP errors with proper status codes
4. Implement retry logic for transient failures (429, 500, 502, 503)
5. Log requests and responses at debug level
6. Add timeout configuration
7. Write tests that mock the HTTP layer
