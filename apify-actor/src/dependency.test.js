/**
 * Test to verify @jest/globals dependency is working
 */

const { describe, test, expect, beforeAll, afterAll } = require('@jest/globals');

describe('Dependency Test Suite', () => {
  beforeAll(() => {
    console.log('Setting up dependency tests...');
  });

  afterAll(() => {
    console.log('Tearing down dependency tests...');
  });

  test('should verify @jest/globals is working', () => {
    expect(true).toBe(true);
  });

  test('should verify expect functions work', () => {
    expect('hello').toEqual('hello');
    expect([1, 2, 3]).toHaveLength(3);
    expect({ name: 'test' }).toHaveProperty('name');
  });
});