import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { PrimaryButton } from '../components/ui/PrimaryButton';
import type { PotWithIngredients } from '../lib/api';
import { round1, round4 } from '../shared/nutrition';
import { COLORS, SPACE, TOUCH_TARGET } from '../theme/tokens';
import { TYPOGRAPHY } from '../theme/typography';
import { PotsScreen, type PotsDataSource } from './PotsScreen';

export type PotsPreviewCase = 'samples' | 'empty' | 'loadError';

function fixturePot(id: string, data: Partial<PotWithIngredients>): PotWithIngredients {
  return {
    id,
    user_id: 'pots-dev',
    client_id: id,
    cooked_at: '2026-12-07T00:00:00Z',
    name: 'Nồi nhà mình',
    status: 'active',
    total_raw_grams: 1200,
    total_cooked_grams: null,
    planned_servings: null,
    consumed_fraction: 0,
    total_kcal: 960,
    total_protein_g: 84,
    total_carb_g: 52,
    total_fat_g: 44,
    pot_ingredients: ['Cá diêu hồng', 'Cà chua', 'Thơm', 'Đậu bắp', 'Giá đỗ', 'Rau thơm', 'Dầu ăn'].map(
      (display_name, index) => ({
        id: `${id}-${index}`,
        pot_id: id,
        display_name,
        raw_grams: index === 6 ? 12 : 198,
        edible_grams: index === 6 ? 12 : 198,
        kcal: index === 6 ? 108 : 142,
        protein_g: index === 6 ? 0 : 14,
        carb_g: index === 6 ? 0 : 8.7,
        fat_g: index === 6 ? 12 : 5.3,
        is_oil_suggestion: index === 6,
        source: 'user',
        confidence: 1,
      }),
    ),
    ...data,
  };
}

function buildMockDataSource(scenario: PotsPreviewCase): PotsDataSource {
  const pots = scenario === 'samples' ? [
    fixturePot('kho', {
      name: 'Thịt kho trứng',
      cooking_method: 'kho',
      planned_servings: 6,
      consumed_fraction: 0.167,
      pot_ingredients: [],
    }),
    fixturePot('ca', {
      name: 'Cá kho tộ',
      cooking_method: 'kho',
      total_cooked_grams: 900,
      planned_servings: 6,
      consumed_fraction: 0.3333,
      pot_ingredients: [],
    }),
    fixturePot('rau', { name: 'Canh rau ngót', cooking_method: 'canh', pot_ingredients: [] }),
    fixturePot('canh', {
      name: 'Canh chua cá với thơm, đậu bắp và rau thơm cho cả nhà cuối tuần',
      cooking_method: 'canh',
      planned_servings: 5,
      consumed_fraction: 0.93,
    }),
    fixturePot('unknown', { pot_ingredients: [] }),
    fixturePot('xao', {
      name: 'Rau xào',
      cooking_method: 'xao',
      status: 'finished',
      planned_servings: 4,
      consumed_fraction: 0.76,
      pot_ingredients: [],
    }),
  ] : [];

  let failLoad = scenario === 'loadError';
  let failWeight = true;
  let failPortion = true;

  async function wait(ms: number) {
    await new Promise<void>((resolve) => setTimeout(resolve, ms));
  }

  function updatePot(id: string | null | undefined, update: (pot: PotWithIngredients) => PotWithIngredients) {
    const index = pots.findIndex((pot) => pot.id === id);
    if (index < 0) throw new Error('Không tìm thấy nồi trong dữ liệu mô phỏng.');
    const updated = update(pots[index]);
    pots[index] = updated;
    return updated;
  }

  return {
    async fetchUserPots() {
      await wait(900);
      if (failLoad) {
        failLoad = false;
        throw new Error('Mất kết nối mô phỏng. Tải lại để xem trạng thái rỗng.');
      }
      return {
        active: pots.filter((pot) => pot.status === 'active'),
        finished: pots.filter((pot) => pot.status === 'finished'),
      };
    },
    async markPotFinished(id, status = 'finished') {
      await wait(500);
      return updatePot(id, (pot) => ({ ...pot, status }));
    },
    async updatePotCookedGrams(id, grams) {
      await wait(1200);
      if (failWeight) {
        failWeight = false;
        throw new Error('Lưu cân chín thất bại (mô phỏng). Bấm Lưu để thử lại.');
      }
      return updatePot(id, (pot) => ({ ...pot, total_cooked_grams: grams === null ? null : round1(grams) }));
    },
    async commitMealRpc(input) {
      await wait(1200);
      if (failPortion) {
        failPortion = false;
        throw new Error('Ghi bữa ăn thất bại (mô phỏng). Bấm Ghi vào hôm nay để thử lại.');
      }
      const item = input.items[0];
      updatePot(item.pot_id, (pot) => ({
        ...pot,
        consumed_fraction: round4(pot.consumed_fraction + (item.portion_fraction ?? 0)),
      }));
      return { total_kcal: item.kcal };
    },
  };
}

function noop() {}

export function PotsPreview({ scenario, onBack }: { scenario: PotsPreviewCase; onBack: () => void }) {
  const [source] = useState(() => buildMockDataSource(scenario));
  const [homeToast, setHomeToast] = useState<string | null>(null);
  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Text style={[TYPOGRAPHY.captionStrong, styles.title]}>Prototype · Dữ liệu mô phỏng</Text>
        <PrimaryButton
          label="Quay lại"
          onPress={onBack}
          variant="secondary"
          fullWidth={false}
          size="sm"
          style={styles.back}
        />
      </View>
      <PotsScreen
        userId="pots-dev"
        refreshTick={0}
        dataSource={source}
        initialToast={homeToast}
        onClearInitialToast={() => setHomeToast(null)}
        onModalChange={noop}
        onMealLoggedFromPot={noop}
        onGoToHome={() => setHomeToast('Mô phỏng chuyển về Hôm nay.')}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.canvas },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACE.lg,
    paddingVertical: SPACE.xs,
    gap: SPACE.sm,
  },
  title: { flex: 1 },
  back: { minHeight: TOUCH_TARGET.min },
});
