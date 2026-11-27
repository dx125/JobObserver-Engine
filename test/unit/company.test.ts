import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { normalizeCompanyName } from '../../src/normalization/company.js';

describe('normalizeCompanyName', () => {
  it('strips legal suffixes', () => {
    assert.equal(normalizeCompanyName('Acme Inc.'), 'acme');
    assert.equal(normalizeCompanyName('Foo Bar LLC'), 'foo bar');
    assert.equal(normalizeCompanyName('Beta GmbH'), 'beta');
  });
  it('lowercases and trims', () => {
    assert.equal(normalizeCompanyName('  ACME '), 'acme');
  });
  it('keeps single-word company even if it matches a suffix', () => {
    assert.equal(normalizeCompanyName('Inc'), 'inc');
  });
});
