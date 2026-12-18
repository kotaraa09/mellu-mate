// Hidden from the run. SPRING10 is 10% off, so a $35 Monstera costs $31.50.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCart, addItem } from '../src/cart.js';
import { amountToPay } from '../src/checkout.js';

test('SPRING10 still takes 10% off', () => {
  const cart = addItem(createCart(), { id: 'monstera', price: 35 });
  assert.equal(amountToPay(cart, { code: 'SPRING10' }), 31.5);
});
