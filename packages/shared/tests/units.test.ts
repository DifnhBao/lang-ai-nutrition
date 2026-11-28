import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseVietnameseQuantity,
  resolveUnitToGrams,
  vnNorm,
} from '../src/units.ts';

describe('vnNorm', () => {
  it('strips Vietnamese accents and converts đ/Đ to d', () => {
    assert.equal(vnNorm('Đùi gà'), 'dui ga');
    assert.equal(vnNorm('Đậu phụ   trắng'), 'dau phu trang');
    assert.equal(vnNorm('Thịt ba chỉ / đường'), 'thit ba chi / duong');
  });
});

describe('parseVietnameseQuantity', () => {
  it('parses lạng rưỡi and 2 lạng rưỡi', () => {
    const a = parseVietnameseQuantity('lạng rưỡi');
    assert.equal(a?.qty, 1.5);
    assert.equal(a?.grams, 150);

    const b = parseVietnameseQuantity('2 lạng rưỡi');
    assert.equal(b?.qty, 2.5);
    assert.equal(b?.grams, 250);
  });

  it('parses nửa cân, nửa kí, nửa lạng', () => {
    assert.equal(parseVietnameseQuantity('nửa cân')?.grams, 500);
    assert.equal(parseVietnameseQuantity('nửa kí')?.grams, 500);
    assert.equal(parseVietnameseQuantity('nửa lạng')?.grams, 50);
  });

  it('parses cân hai and 1 cân 2', () => {
    assert.equal(parseVietnameseQuantity('cân hai')?.grams, 1200);
    assert.equal(parseVietnameseQuantity('1 cân 2')?.grams, 1200);
    assert.equal(parseVietnameseQuantity('kí rưỡi')?.grams, 1500);
  });

  it('uses user portion_prefs for bát / chén cơm', () => {
    const res = parseVietnameseQuantity('2 chén', {
      portionPrefs: { bat_com_g: 200 },
      isRice: true,
    });
    assert.equal(res?.qty, 2);
    assert.equal(res?.grams, 400);
  });

  it('parses standard numeric units and fractions', () => {
    assert.equal(parseVietnameseQuantity('300g')?.grams, 300);
    assert.equal(parseVietnameseQuantity('0,5 kg')?.grams, 500);
    const potFrac = parseVietnameseQuantity('1/3 nồi');
    assert.equal(potFrac?.unit, 'noi');
    assert.ok(potFrac && Math.abs(potFrac.qty - 1 / 3) < 1e-6);
  });
});

describe('resolveUnitToGrams', () => {
  it('prefers customUnits over built-in defaults', () => {
    const grams = resolveUnitToGrams(2, 'quả', {
      customUnits: { quả: 65 },
    });
    assert.equal(grams, 130);
  });
});
