import app from './src/app.js';

// Setup test environment variable for admin operations
process.env.ADMIN_API_KEY = 'test_secret_admin_key_123';

const runTests = async () => {
  const PORT = 5099;
  let allPassed = true;

  const assert = (condition, passMsg, failMsg) => {
    if (condition) {
      console.log(`✅ ${passMsg}`);
    } else {
      console.error(`❌ ${failMsg}`);
      allPassed = false;
    }
  };

  const server = app.listen(PORT, async () => {
    console.log(`Test server running on port ${PORT}`);

    try {
      // Test 1: Health check endpoint (Public GET)
      console.log('\n--- Test 1: GET /api/health ---');
      const healthRes = await fetch(`http://localhost:${PORT}/api/health`);
      const healthData = await healthRes.json();
      assert(
        healthRes.status === 200 && healthData.success === true && healthData.database,
        'Test 1 Passed: Health check is operational and reports database status.',
        'Test 1 Failed: Health check did not return expected structure.'
      );

      // Test 2: Unmatched route (404 handler)
      console.log('\n--- Test 2: GET /api/nonexistent-route ---');
      const notFoundRes = await fetch(`http://localhost:${PORT}/api/nonexistent-route`);
      const notFoundData = await notFoundRes.json();
      assert(
        notFoundRes.status === 404 && notFoundData.success === false,
        'Test 2 Passed: 404 handler returns clean error response.',
        'Test 2 Failed: Unmatched route did not return 404.'
      );

      // Test 3: Invalid ObjectId validation (Public GET)
      console.log('\n--- Test 3: GET /api/stations/invalid-id-xyz ---');
      const invalidIdRes = await fetch(`http://localhost:${PORT}/api/stations/invalid-id-xyz`);
      const invalidIdData = await invalidIdRes.json();
      assert(
        invalidIdRes.status === 400 && invalidIdData.success === false && invalidIdData.error.includes('Invalid station ID format'),
        'Test 3 Passed: Invalid ID format caught and returned 400 Bad Request.',
        'Test 3 Failed: Invalid ID format was not caught.'
      );

      // Test 4: Protected Station Mutations - Unauthenticated (Missing Key)
      console.log('\n--- Test 4: POST /api/stations without x-admin-key ---');
      const noKeyRes = await fetch(`http://localhost:${PORT}/api/stations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Test Station' })
      });
      const noKeyData = await noKeyRes.json();
      assert(
        noKeyRes.status === 401 && noKeyData.success === false && noKeyData.error.includes('Missing required x-admin-key'),
        'Test 4 Passed: Unauthenticated mutation correctly rejected with 401 Unauthorized.',
        'Test 4 Failed: Mutation without key was not rejected with 401.'
      );

      // Test 5: Protected Station Mutations - Forbidden (Invalid Key)
      console.log('\n--- Test 5: POST /api/stations with invalid x-admin-key ---');
      const wrongKeyRes = await fetch(`http://localhost:${PORT}/api/stations`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-key': 'wrong_invalid_key_xyz'
        },
        body: JSON.stringify({ name: 'Test Station' })
      });
      const wrongKeyData = await wrongKeyRes.json();
      assert(
        wrongKeyRes.status === 403 && wrongKeyData.success === false && wrongKeyData.error.includes('Invalid admin API key'),
        'Test 5 Passed: Invalid admin key correctly rejected with 403 Forbidden.',
        'Test 5 Failed: Invalid key was not rejected with 403.'
      );

      // Test 6: Protected Station Mutations - Authenticated with empty payload
      console.log('\n--- Test 6: POST /api/stations with valid x-admin-key but empty body ---');
      const validKeyRes = await fetch(`http://localhost:${PORT}/api/stations`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-key': 'test_secret_admin_key_123'
        },
        body: JSON.stringify({})
      });
      const validKeyData = await validKeyRes.json();
      assert(
        validKeyRes.status === 400 && validKeyData.success === false && Array.isArray(validKeyData.errors),
        'Test 6 Passed: Valid key authorized; payload validator successfully caught missing fields with 400.',
        'Test 6 Failed: Authenticated request validation error did not return 400.'
      );

      // Test 7: Protected PUT / DELETE routes require admin key
      console.log('\n--- Test 7: PUT & DELETE /api/stations/:id require admin key ---');
      const putNoKeyRes = await fetch(`http://localhost:${PORT}/api/stations/507f1f77bcf86cd799439011`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Updated' })
      });
      const deleteNoKeyRes = await fetch(`http://localhost:${PORT}/api/stations/507f1f77bcf86cd799439011`, {
        method: 'DELETE'
      });
      assert(
        putNoKeyRes.status === 401 && deleteNoKeyRes.status === 401,
        'Test 7 Passed: PUT and DELETE routes are both secured with 401 authentication checks.',
        'Test 7 Failed: PUT or DELETE allowed unauthenticated access.'
      );

      // Test 8: CORS Allowed Origin
      console.log('\n--- Test 8: CORS Allowed Origin ---');
      const corsAllowedRes = await fetch(`http://localhost:${PORT}/api/health`, {
        headers: { Origin: 'http://localhost:5173' }
      });
      const corsAllowedHeader = corsAllowedRes.headers.get('access-control-allow-origin');
      assert(
        corsAllowedRes.status === 200 && corsAllowedHeader === 'http://localhost:5173',
        'Test 8 Passed: Configured development origin allowed with Access-Control-Allow-Origin header.',
        `Test 8 Failed: Allowed origin not reflected in header (received: ${corsAllowedHeader}).`
      );

      // Test 9: CORS Disallowed Origin
      console.log('\n--- Test 9: CORS Disallowed Origin ---');
      const corsBlockedRes = await fetch(`http://localhost:${PORT}/api/health`, {
        headers: { Origin: 'http://unauthorized-malicious-site.example.com' }
      });
      const corsBlockedData = await corsBlockedRes.json();
      assert(
        corsBlockedRes.status === 403 && corsBlockedData.error.includes('CORS blocked'),
        'Test 9 Passed: Unauthorized origin strictly rejected with 403 Forbidden.',
        'Test 9 Failed: Unauthorized origin was not blocked with 403.'
      );

      // Test 10: Non-browser request without Origin header
      console.log('\n--- Test 10: Non-browser request without Origin header ---');
      const noOriginRes = await fetch(`http://localhost:${PORT}/api/health`);
      assert(
        noOriginRes.status === 200,
        'Test 10 Passed: Non-browser requests without Origin header permitted for server/mobile clients.',
        'Test 10 Failed: Request without Origin header was blocked.'
      );

      // Test 11: Production Error Masking
      console.log('\n--- Test 11: Production Error Masking ---');
      const originalEnv = process.env.NODE_ENV;
      process.env.NODE_ENV = 'production';

      // Test error handler response directly to verify 500 error sanitization
      const mockReq = { method: 'GET', originalUrl: '/test-error' };
      let capturedStatus = 0;
      let capturedResponse = null;
      const mockRes = {
        status: (code) => {
          capturedStatus = code;
          return {
            json: (payload) => {
              capturedResponse = payload;
              return payload;
            }
          };
        }
      };

      const { errorHandler } = await import('./src/middleware/errorHandler.js');
      errorHandler(new Error('Internal database driver crashed with sensitive query credentials'), mockReq, mockRes, () => {});

      process.env.NODE_ENV = originalEnv;

      assert(
        capturedStatus === 500 &&
        capturedResponse.success === false &&
        capturedResponse.error.includes('internal server error occurred') &&
        !capturedResponse.error.includes('sensitive query credentials'),
        'Test 11 Passed: Production mode masks internal 500 error messages from responses.',
        'Test 11 Failed: Production mode leaked sensitive internal error details.'
      );

      // Test 12: Stations endpoint when database is disconnected (requireDB middleware)
      console.log('\n--- Test 12: GET /api/stations without DB connected ---');
      const stationsRes = await fetch(`http://localhost:${PORT}/api/stations`);
      const stationsData = await stationsRes.json();
      assert(
        stationsRes.status === 503 && stationsData.success === false,
        'Test 12 Passed: Gracefully handled disconnected DB with 503 status.',
        'Test 12 Failed: Disconnected DB did not return 503 status.'
      );

      // Test 13: Liveness vs Database Readiness Distinguishability
      console.log('\n--- Test 13: Liveness vs Database Readiness Distinguishability ---');
      const livenessRes = await fetch(`http://localhost:${PORT}/api/health`);
      const livenessData = await livenessRes.json();
      assert(
        livenessRes.status === 200 &&
        livenessData.success === true &&
        typeof livenessData.database?.connected === 'boolean' &&
        typeof livenessData.database?.status === 'string',
        'Test 13 Passed: Liveness (200 OK) and Database Readiness (database.connected) are cleanly distinguishable.',
        'Test 13 Failed: Health endpoint does not properly distinguish liveness and readiness.'
      );

      // Test 14: Graceful shutdown exports and configuration
      console.log('\n--- Test 14: Graceful shutdown configuration ---');
      const serverModule = await import('./server.js');
      assert(
        typeof serverModule.gracefulShutdown === 'function' && serverModule.server !== undefined,
        'Test 14 Passed: Server exports gracefulShutdown handler and HTTP server instance.',
        'Test 14 Failed: Server missing gracefulShutdown export.'
      );

      // Test 15: Production Static Asset Serving (Unified Service)
      console.log('\n--- Test 15: Production Static Asset Serving ---');
      const rootRes = await fetch(`http://localhost:${PORT}/`);
      const rootText = await rootRes.text();
      const isHtml = rootRes.headers.get('content-type')?.includes('text/html');
      assert(
        rootRes.status === 200 && isHtml && rootText.includes('<div id="root">'),
        'Test 15 Passed: Unified service serves compiled frontend index.html on root route.',
        'Test 15 Failed: Root route did not deliver frontend index.html.'
      );

      // Test 16: SPA Route Fallback (Deep Linking / Client-side routing)
      console.log('\n--- Test 16: SPA Route Fallback for Deep Links ---');
      const spaRes = await fetch(`http://localhost:${PORT}/home`);
      const spaText = await spaRes.text();
      const isSpaHtml = spaRes.headers.get('content-type')?.includes('text/html');
      assert(
        spaRes.status === 200 && isSpaHtml && spaText.includes('<div id="root">'),
        'Test 16 Passed: SPA fallback delivers index.html for client-side route (/home).',
        'Test 16 Failed: SPA fallback failed for /home route.'
      );

      // Test 17: Unknown API routes return JSON error, not HTML
      console.log('\n--- Test 17: Unknown API routes return JSON 404, not HTML ---');
      const apiNotFoundRes = await fetch(`http://localhost:${PORT}/api/nonexistent-deep-endpoint`);
      const apiContentType = apiNotFoundRes.headers.get('content-type') || '';
      const apiNotFoundData = await apiNotFoundRes.json().catch(() => null);
      assert(
        apiNotFoundRes.status === 404 &&
        apiContentType.includes('application/json') &&
        apiNotFoundData?.success === false &&
        apiNotFoundData?.error?.includes('Endpoint not found'),
        'Test 17 Passed: Unknown /api/* routes return clean JSON 404 and never return frontend HTML.',
        'Test 17 Failed: Unknown /api/* route did not return proper JSON 404 error.'
      );

      console.log('\n=======================================');
      if (allPassed) {
        console.log('✅ ALL 17 SECURITY, UNIFIED HOSTING & INTEGRATION CHECKS PASSED!');
      } else {
        console.error('❌ SOME CHECKS FAILED. PLEASE REVIEW LOGS.');
        process.exitCode = 1;
      }
      console.log('=======================================');
    } catch (err) {
      console.error('Error running tests:', err);
      process.exitCode = 1;
    } finally {
      server.close(() => {
        console.log('Test server closed cleanly.');
      });
    }
  });
};

runTests();
