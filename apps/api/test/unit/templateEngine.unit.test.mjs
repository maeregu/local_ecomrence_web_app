import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { renderTemplate } from '../../src/services/notifications/templateEngine.js';

describe('notification template security', () => {
  it('escapes HTML in interpolated variables', () => {
    const out = renderTemplate('Hello {{name}}', { name: '<script>alert(1)</script>' });
    assert.ok(!out.includes('<script>'));
    assert.ok(out.includes('&lt;script&gt;'));
  });

  it('supports placeholders', () => {
    assert.equal(renderTemplate('Order {{orderNumber}}', { orderNumber: 'MM-1' }), 'Order MM-1');
  });
});
