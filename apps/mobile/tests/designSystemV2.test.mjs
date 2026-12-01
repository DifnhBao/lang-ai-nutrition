import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildRingArcNodes,
  computeCalorieRingState,
  interpolateHexColor,
  sampleGradientColor,
} from '../src/components/ui/calorieRingMath.ts';
import {
  calcBmi,
  formatViDecimal,
  formatVietnamFullDate,
  formatVietnamShortDate,
  formatViNumber,
} from '../src/theme/formatters.ts';

test('CalorieRing state: 0% (empty)', () => {
  const s = computeCalorieRingState(0, 2480);
  assert.equal(s.status, 'empty');
  assert.equal(s.clampedRatio, 0);
  assert.equal(s.rawRatio, 0);
  assert.equal(s.pct, 0);
  assert.equal(s.remaining, 2480);
  assert.equal(s.overBy, 0);
});

test('CalorieRing state: 25%, 50%, 75% progress', () => {
  const s25 = computeCalorieRingState(620, 2480);
  assert.equal(s25.status, 'progress');
  assert.equal(s25.pct, 25);
  assert.equal(s25.clampedRatio, 0.25);
  assert.equal(s25.remaining, 1860);

  const s50 = computeCalorieRingState(1240, 2480);
  assert.equal(s50.status, 'progress');
  assert.equal(s50.pct, 50);
  assert.equal(s50.clampedRatio, 0.5);
  assert.equal(s50.remaining, 1240);

  const s75 = computeCalorieRingState(1860, 2480);
  assert.equal(s75.status, 'progress');
  assert.equal(s75.pct, 75);
  assert.equal(s75.clampedRatio, 0.75);
  assert.equal(s75.remaining, 620);
});

test('CalorieRing state: 100% and slight over within +80 kcal threshold -> complete', () => {
  const s100 = computeCalorieRingState(2480, 2480, 80);
  assert.equal(s100.status, 'complete');
  assert.equal(s100.clampedRatio, 1);
  assert.equal(s100.remaining, 0);
  assert.equal(s100.overBy, 0);

  const sAtBoundary = computeCalorieRingState(2560, 2480, 80);
  assert.equal(sAtBoundary.status, 'complete');
  assert.equal(sAtBoundary.clampedRatio, 1);
  assert.equal(sAtBoundary.overBy, 80);
});

test('CalorieRing state: over target (> +80 kcal) clamps visual ratio separately from real numbers', () => {
  const sOver = computeCalorieRingState(2720, 2480, 80);
  assert.equal(sOver.status, 'over');
  assert.equal(sOver.clampedRatio, 1);
  assert.equal(sOver.consumed, 2720);
  assert.equal(sOver.target, 2480);
  assert.equal(sOver.overBy, 240);
  assert.equal(sOver.remaining, 0);
  assert.equal(sOver.pct, 110);
});

test('CalorieRing state: target = 0, null, undefined, NaN, negative inputs handled safely', () => {
  for (const badTarget of [0, -500, null, undefined, Number.NaN]) {
    const s = computeCalorieRingState(500, badTarget);
    assert.equal(s.status, 'unset');
    assert.equal(s.clampedRatio, 0);
    assert.equal(s.pct, 0);
    assert.equal(s.target, 0);
    assert.equal(Number.isFinite(s.rawRatio), true);
  }

  const sNegConsumed = computeCalorieRingState(-120, 2000);
  assert.equal(sNegConsumed.status, 'empty');
  assert.equal(sNegConsumed.consumed, 0);
  assert.equal(sNegConsumed.remaining, 2000);
});

test('buildRingArcNodes: 0 nodes for empty/complete/over (seamless solid border ring)', () => {
  const stops = ['#BCE07E', '#579655', '#214E39'];
  assert.equal(
    buildRingArcNodes({
      size: 136,
      strokeWidth: 12,
      clampedRatio: 0,
      status: 'empty',
      gradientStops: stops,
    }).length,
    0,
  );
  assert.equal(
    buildRingArcNodes({
      size: 136,
      strokeWidth: 12,
      clampedRatio: 1,
      status: 'complete',
      gradientStops: stops,
    }).length,
    0,
  );
  assert.equal(
    buildRingArcNodes({
      size: 136,
      strokeWidth: 12,
      clampedRatio: 1,
      status: 'over',
      gradientStops: stops,
    }).length,
    0,
  );
});

test('buildRingArcNodes: progress uses float centers, rounded circle caps & tangent capsules without excess Views', () => {
  const stops = ['#BCE07E', '#579655', '#214E39'];
  const half = buildRingArcNodes({
    size: 136,
    strokeWidth: 12,
    clampedRatio: 0.5,
    status: 'progress',
    gradientStops: stops,
  });
  assert.ok(half.length >= 16 && half.length <= 50);

  // Start cap at 12 o'clock: cx = 68, cy = 6, exact circle width === height === 12
  assert.ok(Math.abs(half[0].cx - 68) < 0.01);
  assert.ok(Math.abs(half[0].cy - 6) < 0.01);
  assert.equal(half[0].width, 12);
  assert.equal(half[0].height, 12);
  assert.equal(half[0].angleDeg, 0);
  assert.equal(half[0].color, '#BCE07E');

  // End cap at 6 o'clock (50%): cx = 68, cy = 130, exact circle width === height === 12
  const lastHalf = half[half.length - 1];
  assert.ok(Math.abs(lastHalf.cx - 68) < 0.01);
  assert.ok(Math.abs(lastHalf.cy - 130) < 0.01);
  assert.equal(lastHalf.width, 12);
  assert.equal(lastHalf.height, 12);
  assert.equal(lastHalf.angleDeg, 0);
  assert.equal(lastHalf.color, '#579655');

  // Interior nodes are wider tangent capsules that bridge consecutive centers smoothly
  const mid = half[Math.floor(half.length / 2)];
  assert.ok(mid.width > 12);
  assert.equal(mid.height, 12);
  assert.ok(Math.abs(mid.angleDeg - 90) < 5);

  const q75 = buildRingArcNodes({
    size: 136,
    strokeWidth: 12,
    clampedRatio: 0.75,
    status: 'progress',
    gradientStops: stops,
  });
  assert.ok(q75.length <= 65, `Expected lean View count at 75%, got ${q75.length}`);
});

test('color interpolation & Vietnamese formatters / BMI helpers', () => {
  assert.equal(interpolateHexColor('#000000', '#FFFFFF', 0), '#000000');
  assert.equal(interpolateHexColor('#000000', '#FFFFFF', 1), '#FFFFFF');
  assert.equal(sampleGradientColor(['#BCE07E', '#579655', '#214E39'], 0.5), '#579655');

  assert.equal(formatViNumber(1798), '1.798');
  assert.equal(formatViDecimal(70, 1), '70,0');
  assert.equal(formatViDecimal(22.86, 1), '22,9');

  const sampleDate = new Date('2025-01-08T03:00:00Z');
  assert.equal(formatVietnamFullDate(sampleDate), 'Thứ Tư, 08 tháng 1');
  assert.equal(formatVietnamShortDate(sampleDate), 'T4, 08/01');

  assert.equal(calcBmi(70, 175), 22.9);
  assert.equal(calcBmi(null, 175), null);
  assert.equal(calcBmi(70, 0), null);
});
