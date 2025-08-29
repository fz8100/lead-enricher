/**
 * Test to verify @jest/globals dependency is working
 */

const { describe, test, expect, beforeAll, afterAll } = require('@jest/globals');

describe('Jest Globals Dependency Test', () => {
  beforeAll(() => {
    console.log('@jest/globals beforeAll is working');
  });

  afterAll(() => {
    console.log('@jest/globals afterAll is working');
  });

  test('should verify @jest/globals is available and working', () => {
    expect(typeof describe).toBe('function');
    expect(typeof test).toBe('function');
    expect(typeof expect).toBe('function');
    expect(typeof beforeAll).toBe('function');
    expect(typeof afterAll).toBe('function');
  });

  test('should verify expect matchers work correctly', () => {
    expect('hello').toEqual('hello');
    expect([1, 2, 3]).toHaveLength(3);
    expect({ name: 'test' }).toHaveProperty('name', 'test');
    expect(42).toBeGreaterThan(0);
    expect('jest').toContain('est');
  });
});