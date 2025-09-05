// Basic utility tests for Duplicate Tab Focuser
// Run with: node test/utils.test.js

class TestRunner {
  constructor() {
    this.tests = [];
    this.passed = 0;
    this.failed = 0;
  }

  test(name, fn) {
    this.tests.push({ name, fn });
  }

  async run() {
    console.log('Running tests...\n');
    
    for (const { name, fn } of this.tests) {
      try {
        await fn();
        console.log(`✅ ${name}`);
        this.passed++;
      } catch (error) {
        console.log(`❌ ${name}: ${error.message}`);
        this.failed++;
      }
    }

    console.log(`\nResults: ${this.passed} passed, ${this.failed} failed`);
    process.exit(this.failed > 0 ? 1 : 0);
  }

  assert(condition, message) {
    if (!condition) {
      throw new Error(message || 'Assertion failed');
    }
  }

  assertEqual(actual, expected, message) {
    if (actual !== expected) {
      throw new Error(message || `Expected ${expected}, got ${actual}`);
    }
  }
}

// Mock URL normalization function
function normalizeUrl(url) {
  try {
    const urlObj = new URL(url);
    urlObj.hash = '';
    
    const trackingParams = [
      'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 
      'ref', 'source', 'fbclid', 'gclid', '_ga', 'mc_cid', 'mc_eid',
      'campaign_id', 'ad_id', 'gad_source', 'gclsrc'
    ];
    trackingParams.forEach(param => {
      urlObj.searchParams.delete(param);
    });
    
    return urlObj.toString();
  } catch (error) {
    return url;
  }
}

// Tests
const runner = new TestRunner();

runner.test('normalizeUrl should remove tracking parameters', () => {
  const input = 'https://example.com/page?utm_source=google&utm_medium=cpc&id=123';
  const expected = 'https://example.com/page?id=123';
  const result = normalizeUrl(input);
  runner.assertEqual(result, expected);
});

runner.test('normalizeUrl should remove hash fragments', () => {
  const input = 'https://example.com/page#section1';
  const expected = 'https://example.com/page';
  const result = normalizeUrl(input);
  runner.assertEqual(result, expected);
});

runner.test('normalizeUrl should handle malformed URLs gracefully', () => {
  const input = 'not-a-url';
  const result = normalizeUrl(input);
  runner.assertEqual(result, input);
});

runner.test('normalizeUrl should preserve important query parameters', () => {
  const input = 'https://example.com/search?q=test&page=2&utm_source=google';
  const expected = 'https://example.com/search?q=test&page=2';
  const result = normalizeUrl(input);
  runner.assertEqual(result, expected);
});

// Run tests
runner.run();
