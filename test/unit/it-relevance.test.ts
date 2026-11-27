import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isLikelyItJob } from '../../src/normalization/it-relevance.js';

const matches = (title: string | null, description?: string) =>
  isLikelyItJob(title, description).isMatch;

describe('isLikelyItJob', () => {
  it('accepts engineer titles', () => {
    assert.equal(matches('Senior Software Engineer'), true);
    assert.equal(matches('Backend Developer'), true);
    assert.equal(matches('DevOps Engineer'), true);
  });

  it('accepts language-specific titles', () => {
    assert.equal(matches('Senior C# Developer'), true);
    assert.equal(matches('Flutter Developer (Mobile)'), true);
    assert.equal(matches('Golang Backend Engineer'), true);
    assert.equal(matches('.NET Architect'), true);
  });

  it('rejects clearly non-IT titles', () => {
    assert.equal(matches('Cashier'), false);
    assert.equal(matches('Truck Driver'), false);
    assert.equal(matches('Registered Nurse'), false);
    assert.equal(matches('Construction Worker'), false);
    assert.equal(matches('Senior Accountant'), false);
  });

  it('deny-hit on title overrides tech keywords in description', () => {
    assert.equal(
      matches('Cashier — POS System', 'Use our Java-based point-of-sale system to ring up customers.'),
      false,
    );
  });

  it('falls back to description when title is generic', () => {
    assert.equal(
      matches('Engineer III', 'You will work with React, Node.js and TypeScript on our web platform.'),
      true,
    );
  });

  it('rejects empty/missing title', () => {
    assert.equal(matches(null), false);
    assert.equal(matches(''), false);
  });

  it('rejects title with no IT signal and no description', () => {
    assert.equal(matches('Operations Manager'), false);
  });
});
